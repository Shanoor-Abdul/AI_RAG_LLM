import { pipeline, env } from '@huggingface/transformers';
import { config } from './config.js';

env.allowLocalModels = false;
env.useBrowserCache = false;

let extractorPromise;

async function getExtractor() {
  if (!extractorPromise) {
    console.log('Loading local embedding model:', config.embeddingModel);
    extractorPromise = pipeline('feature-extraction', config.embeddingModel);
  }
  return extractorPromise;
}

export async function embedText(text) {
  const extractor = await getExtractor();
  const output = await extractor(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}
