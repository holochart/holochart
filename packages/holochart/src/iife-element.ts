import { createChart, figureFromJSON } from '@mk7s/holochart-runtime';
import { registerElement } from './element/register.ts';

registerElement(createChart, figureFromJSON);
