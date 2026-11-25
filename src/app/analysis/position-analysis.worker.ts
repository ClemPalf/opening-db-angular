import { suggestMoves } from './position-analysis';

addEventListener('message', ({ data }: MessageEvent<string>) => {
  postMessage(suggestMoves(data));
});
