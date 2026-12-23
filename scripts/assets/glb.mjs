import { Accessor, Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';

const POSITION_STEP = 2 ** -13;

const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const round = (values) => values.map((value) => Math.round(value / POSITION_STEP) * POSITION_STEP);
const isInUnitSquare = (values) => values.every((value) => value >= 0 && value <= 1);
const toUnits = (values) => Uint16Array.from(values, (value) => Math.round(value * 65535));

/** Geometry only, one mesh per level of detail. Positions stay floats, so that no node has to scale them back. */
export function writeGlb(lods) {
  const document = new Document();
  document.createExtension(KHRMeshQuantization).setRequired(true);
  document.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const buffer = document.createBuffer();
  const accessor = (type, array, normalized = false) =>
    document.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
  const scene = document.createScene();
  lods.forEach(({ indices, position, normal, uv }, level) => {
    const isSmall = position.length / 3 < 65536;
    const isPacked = isInUnitSquare(uv);
    const primitive = document.createPrimitive()
      .setIndices(accessor(Accessor.Type.SCALAR, isSmall ? Uint16Array.from(indices) : indices))
      .setAttribute('POSITION', accessor(Accessor.Type.VEC3, round(position)))
      .setAttribute('NORMAL', accessor(Accessor.Type.VEC3, normal))
      .setAttribute('TEXCOORD_0', accessor(Accessor.Type.VEC2, isPacked ? toUnits(uv) : uv, isPacked));
    const name = `lod${level}`;
    scene.addChild(document.createNode(name).setMesh(document.createMesh(name).addPrimitive(primitive)));
  });
  return io.writeBinary(document);
}
