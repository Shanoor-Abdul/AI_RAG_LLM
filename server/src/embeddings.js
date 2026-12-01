import { pipeline, env } from '@huggingface/transformers';
import { config } from './config.js';

env.allowLocalModels = false;
env.useBrowserCache = false;

let extractorPromise;

async function getExtractor() {
  if (!extractorPromise) {
    console.log('Loading local embedding model:', config.embeddingModel);
    extractorPromise = pipeline('feature-extraction', config.embeddingModel)
      .then((extractor) => {
        console.log('Embedding model loaded successfully.');
        return extractor;
      })
      .catch((error) => {
        extractorPromise = undefined;
        console.error('Embedding model failed to load:', error.message);
        throw error;
      });
  }
  return extractorPromise;
}

export async function embedText(text) {
  const extractor = await getExtractor();
  const output = await extractor(text, { pooling: 'mean', normalize: true });
  const embedding = Array.from(output.data);
  if (embedding.length !== config.embeddingDimensions) {
    throw new Error('Embedding dimension mismatch: expected ' + config.embeddingDimensions + ', received ' + embedding.length);
  }
  return embedding;
}
