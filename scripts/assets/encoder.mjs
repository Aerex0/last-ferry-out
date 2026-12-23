import { parentPort } from 'node:worker_threads';
import { NodeBasisEncoder } from 'ktx2-encoder';

const RGBA_BYTES = 0;
const RGBA_FLOATS = 1;

const { BasisEncoder } = await new NodeBasisEncoder().init();

function run(configure, capacity) {
  const encoder = new BasisEncoder();
  try {
    encoder.setStatusOutput(false);
    encoder.setCreateKTX2File(true);
    encoder.setMipGen(true);
    configure(encoder);
    const output = new Uint8Array(capacity);
    const length = encoder.encode(output);
    if (length === 0) throw new Error('KTX2 encoding failed');
    return output.slice(0, length);
  } finally {
    encoder.delete();
  }
}

function encodePixels({ data, width, height }, { kind, precise = false, flip = true, wraps = true }) {
  const isColour = kind === 'colour';
  return run((encoder) => {
    encoder.setYFlip(flip);
    encoder.setMipWrapping(wraps);
    encoder.setMipSRGB(isColour);
    encoder.setPerceptual(isColour);
    encoder.setKTX2AndBasisSRGBTransferFunc(isColour);
    encoder.setUASTC(precise);
    if (precise) {
      encoder.setPackUASTCFlags(2);
      encoder.setKTX2UASTCSupercompression(true);
      encoder.setRDOUASTC(true);
      encoder.setRDOUASTCQualityScalar(1);
      encoder.setRDOUASTCDictSize(256);
    } else {
      if (kind === 'normal') encoder.setNormalMapPreset();
      encoder.setETC1SCompressionLevel(2);
      encoder.setQualityLevel(kind === 'data' ? 200 : 255);
    }
    if (kind === 'normal') encoder.setMipRenormalize(true);
    encoder.setSliceSourceImage(0, new Uint8Array(data), width, height, RGBA_BYTES);
  }, width * height * 8);
}

/** Float RGBA to UASTC HDR, which becomes BC6H on the GPU. */
function encodeRadiance({ data, width, height }, { flip = true }) {
  return run((encoder) => {
    encoder.setMipGen(false);
    encoder.setYFlip(flip);
    encoder.setHDR(true);
    encoder.setUASTCHDRQualityLevel(2);
    encoder.setKTX2UASTCSupercompression(true);
    encoder.setSliceSourceImageHDR(0, new Uint8Array(data.buffer), width, height, RGBA_FLOATS, true, 100);
  }, width * height * 2 + 65536);
}

parentPort.on('message', ({ image, options }) => {
  try {
    const bytes = options.kind === 'radiance' ? encodeRadiance(image, options) : encodePixels(image, options);
    parentPort.postMessage({ bytes }, [bytes.buffer]);
  } catch (error) {
    parentPort.postMessage({ error });
  }
});
