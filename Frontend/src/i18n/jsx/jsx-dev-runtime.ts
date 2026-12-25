// JSX runtime used for every component in src: identical to React's, but UI text is translated on the way out.
import * as React from 'react/jsx-dev-runtime';
import { translateProps } from '../autoTranslate';

export const Fragment = React.Fragment;
export const jsxDEV = (type: any, props: any, ...rest: any[]) =>
  (React as any).jsxDEV(type, translateProps(type, props), ...rest);
