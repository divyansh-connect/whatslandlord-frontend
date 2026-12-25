// JSX runtime used for every component in src: identical to React's, but UI text is translated on the way out.
import { Fragment, jsx as reactJsx, jsxs as reactJsxs } from 'react/jsx-runtime';
import { translateProps } from '../autoTranslate';

export { Fragment };
export const jsx = (type: any, props: any, key: any) => reactJsx(type, translateProps(type, props), key);
export const jsxs = (type: any, props: any, key: any) => reactJsxs(type, translateProps(type, props), key);
