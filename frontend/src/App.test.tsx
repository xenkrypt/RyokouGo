import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from './App';

describe('App', () => {
  it('shows the app name as a heading', () => {
    const html = renderToString(<App />);
    expect(html).toContain('<h1');
    expect(html).toContain('RyokouGo');
  });
});
