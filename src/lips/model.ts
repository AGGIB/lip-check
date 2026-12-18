import { validateModel, type SoftmaxModel } from './classifier';
import raw from './model.json';

/** The classifier shipped with the app: trained on GRID speakers by `eval/train.ts` (bootstrap weights until then). */
export const LIP_MODEL: SoftmaxModel = validateModel(raw);
