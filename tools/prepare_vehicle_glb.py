"""Prepare textured GLB LODs from preserved Blender exports.

Meshoptimizer simplifies topology while retaining exact source UV/normal values.
Pillow reduces embedded textures; the source files are never modified.
"""
import argparse
import io
import json
import struct
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

DTYPES = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}


def read_glb(path):
    data = path.read_bytes()
    assert data[:4] == b'glTF'
    size, kind = struct.unpack_from('<II', data, 12)
    doc = json.loads(data[20:20 + size])
    offset = 20 + size
    binary_size, _ = struct.unpack_from('<II', data, offset)
    return doc, memoryview(data)[offset + 8:offset + 8 + binary_size]


def accessor(doc, binary, index):
    item = doc['accessors'][index]
    view = doc['bufferViews'][item['bufferView']]
    width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[item['type']]
    dtype = np.dtype(DTYPES[item['componentType']]).newbyteorder('<')
    start = view.get('byteOffset', 0) + item.get('byteOffset', 0)
    stride = view.get('byteStride', width * dtype.itemsize)
    result = np.ndarray((item['count'], width), dtype=dtype, buffer=binary,
                        offset=start, strides=(stride, dtype.itemsize))
    return np.array(result)


def cluster(pos, normal, uv, indices, cell, uv_steps):
    # Separate opposite faces and UV islands while merging nearby vertices.
    key = np.column_stack((np.rint(pos / cell).astype(np.int32),
                           np.rint(uv * uv_steps).astype(np.int32),
                           np.rint(normal).astype(np.int32)))
    _, inverse = np.unique(key, axis=0, return_inverse=True)
    count = int(inverse.max()) + 1
    sums = []
    weights = np.bincount(inverse, minlength=count)
    for values in (pos, normal, uv):
        sums.append(np.column_stack([np.bincount(inverse, weights=values[:, i], minlength=count)
                                     for i in range(values.shape[1])]) / weights[:, None])
    mapped = inverse[indices].reshape(-1, 3)
    keep = (mapped[:, 0] != mapped[:, 1]) & (mapped[:, 1] != mapped[:, 2]) & (mapped[:, 2] != mapped[:, 0])
    mapped = mapped[keep]
    used, compact = np.unique(mapped, return_inverse=True)
    p, n, t = (x[used].astype('<f4') for x in sums)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-8)
    return p, n, t, compact.astype('<u4').reshape(-1, 3)


def meshopt(pos, normal, uv, indices, target_count, error):
    with tempfile.TemporaryDirectory(prefix='vida-meshopt-') as directory:
        base = Path(directory)
        pos_path, attr_path, idx_path, out_path = [base / name for name in ('position.bin', 'attributes.bin', 'indices.bin', 'simplified.bin')]
        pos.astype('<f4').tofile(pos_path)
        np.column_stack((uv, normal)).astype('<f4').tofile(attr_path)
        indices.astype('<u4').tofile(idx_path)
        result = subprocess.run(['node', str(Path(__file__).with_name('meshopt_simplify.mjs')),
                                 str(pos_path), str(attr_path), str(idx_path), str(out_path),
                                 str(target_count), str(error)], capture_output=True, text=True, check=True)
        output = np.fromfile(out_path, dtype='<u4')
        print(' meshopt:', result.stdout.strip(), 'triangles/error')
    used, remapped = np.unique(output, return_inverse=True)
    return pos[used].astype('<f4'), normal[used].astype('<f4'), uv[used].astype('<f4'), remapped.astype('<u4').reshape(-1, 3)


def prepare(source, target, cell, texture_size, uv_steps, method, target_triangles, error):
    doc, binary = read_glb(source)
    names = (['Body', 'WheelFrontLeft', 'WheelFrontRight', 'Residual', 'WheelRearRight', 'WheelRearLeft']
             if 'viatura' in source.name.lower() else ['MainRotor', 'Fuselage'])
    for node, name in zip(doc['nodes'], names):
        node['name'] = name
    out = bytearray()
    views, accessors = [], []

    def add(data, kind=None):
        while len(out) % 4:
            out.append(0)
        start = len(out)
        out.extend(data)
        view = {'buffer': 0, 'byteOffset': start, 'byteLength': len(data)}
        if kind:
            view['target'] = kind
        views.append(view)
        return len(views) - 1

    def add_array(array, semantic):
        view = add(array.tobytes(), 34963 if semantic == 'indices' else 34962)
        comp = 5125 if semantic == 'indices' else 5126
        item = {'bufferView': view, 'componentType': comp, 'count': len(array),
                'type': 'SCALAR' if semantic == 'indices' else 'VEC' + str(array.shape[1])}
        if semantic == 'POSITION':
            item['min'] = array.min(axis=0).tolist()
            item['max'] = array.max(axis=0).tolist()
        accessors.append(item)
        return len(accessors) - 1

    total = 0
    original_triangles = sum(doc['accessors'][prim['indices']]['count'] // 3
                             for mesh in doc['meshes'] for prim in mesh['primitives'])
    ratio = min(1.0, target_triangles / original_triangles) if target_triangles else 1.0
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            pos = accessor(doc, binary, prim['attributes']['POSITION'])
            normal = accessor(doc, binary, prim['attributes']['NORMAL'])
            uv = accessor(doc, binary, prim['attributes']['TEXCOORD_0'])
            indices = accessor(doc, binary, prim['indices']).reshape(-1)
            if len(indices) <= 3:
                prim['_discard'] = True
                continue
            if method == 'meshopt':
                if len(indices) < 6000 or ratio >= 1:
                    used, remapped = np.unique(indices, return_inverse=True)
                    p,n,t,triangles = pos[used],normal[used],uv[used],remapped.astype('<u4').reshape(-1,3)
                else:
                    p,n,t,triangles = meshopt(pos,normal,uv,indices,int(len(indices)*ratio),error)
            else:
                p, n, t, triangles = cluster(pos, normal, uv, indices, cell, uv_steps)
            total += len(triangles)
            prim['attributes'] = {'POSITION': add_array(p, 'POSITION'),
                                  'NORMAL': add_array(n, 'NORMAL'),
                                  'TEXCOORD_0': add_array(t, 'TEXCOORD_0')}
            prim['indices'] = add_array(triangles.reshape(-1), 'indices')
        mesh['primitives'] = [p for p in mesh['primitives'] if not p.pop('_discard', False)]

    for node in doc.get('nodes', []):
        if 'mesh' in node and not doc['meshes'][node['mesh']]['primitives']:
            node.pop('mesh')

    for image in doc.get('images', []):
        view = doc['bufferViews'][image['bufferView']]
        start = view.get('byteOffset', 0)
        raw = bytes(binary[start:start + view['byteLength']])
        with Image.open(io.BytesIO(raw)) as im:
            im.thumbnail((texture_size, texture_size), Image.Resampling.LANCZOS)
            output = io.BytesIO()
            if image['mimeType'] == 'image/png':
                im.save(output, 'PNG', optimize=True)
            else:
                im.convert('RGB').save(output, 'JPEG', quality=84, optimize=True)
        image['bufferView'] = add(output.getvalue())
    doc['bufferViews'], doc['accessors'], doc['buffers'] = views, accessors, [{'byteLength': len(out)}]
    doc.pop('animations', None)
    json_bytes = json.dumps(doc, separators=(',', ':')).encode()
    json_bytes += b' ' * ((-len(json_bytes)) % 4)
    while len(out) % 4:
        out.append(0)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(json_bytes) + 8 + len(out))
                       + struct.pack('<I4s', len(json_bytes), b'JSON') + json_bytes
                       + struct.pack('<I4s', len(out), b'BIN\0') + out)
    print(f'{target}: {total:,} triangles, {target.stat().st_size / 1048576:.1f} MiB')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('target', type=Path)
    parser.add_argument('--cell', type=float, default=.02, help='cluster mode only')
    parser.add_argument('--texture-size', type=int, default=1024)
    parser.add_argument('--uv-steps', type=int, default=24)
    parser.add_argument('--method', choices=['meshopt','cluster'], default='meshopt')
    parser.add_argument('--target-triangles', type=int, default=0)
    parser.add_argument('--error', type=float, default=.05)
    args = parser.parse_args()
    prepare(args.source, args.target, args.cell, args.texture_size, args.uv_steps,
            args.method, args.target_triangles, args.error)
