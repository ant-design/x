/**
 * The bundled themes must mirror with `dir="rtl"`: a blockquote in an Arabic
 * answer carries its bar on the right and the external-link arrow trails the
 * text on the left. Physical `left` / `right` declarations do not flip.
 */
import fs from 'fs';
import path from 'path';

const themesDir = path.resolve(__dirname, '../../themes');

describe('x-markdown themes in RTL', () => {
  it.each(['light', 'dark'])(
    '%s theme styles blockquote and link arrow with logical sides',
    (name) => {
      const css = fs.readFileSync(path.join(themesDir, `${name}.css`), 'utf8');
      const rule = (selector: string) =>
        css.match(new RegExp(`\\.x-markdown-${name} ${selector} \\{[^}]*\\}`))![0];

      const blockquote = rule('blockquote');
      expect(blockquote).toContain('border-inline-start:');
      expect(blockquote).not.toMatch(/border-left|border-right/);
      // 0 r r 0 shorthand would round the bar side in RTL
      expect(blockquote).not.toMatch(/border-radius: 0 var/);

      const arrow = rule('a::after');
      expect(arrow).toContain('margin-inline-start: 4px');
      expect(arrow).not.toMatch(/margin-left/);
    },
  );
});
