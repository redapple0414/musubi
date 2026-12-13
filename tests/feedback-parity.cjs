/* oxlint-disable typescript/no-require-imports -- Server-render the actual shared form without browser or API access. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
const cache = new Map();
function compile(relative) {
  if (cache.has(relative)) return cache.get(relative);
  const file = path.join(root, relative),
    unit = new Module(file);
  unit.require = (name) => {
    if (name === './ui/dialog')
      return {
        Dialog: () => null,
        DialogContent: () => null,
        DialogDescription: () => null,
        DialogTitle: () => null,
      };
    if (name === './header-actions') return { HeaderActions: () => null };
    if (name === './native-link') return { NativeLink: () => null };
    if (name === '@/lib/gifts')
      return {
        isCountry: (value) =>
          ['japan', 'scotland', 'india', 'mexico', 'trinidad'].includes(value),
      };
    if (name === '@/lib/display-language')
      return { initialDisplayLocale: () => 'en' };
    if (name.endsWith('.json'))
      return JSON.parse(
        fs.readFileSync(
          name.startsWith('@/')
            ? path.join(root, name.slice(2))
            : path.resolve(path.dirname(file), name),
          'utf8',
        ),
      );
    if (name.startsWith('@/')) return compile(name.slice(2) + '.ts');
    if (name.startsWith('.'))
      return compile(
        path.relative(root, path.resolve(path.dirname(file), name + '.ts')),
      );
    return require(name);
  };
  unit._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
  cache.set(relative, unit.exports);
  return unit.exports;
}
const { FeedbackForm } = compile('components/feedback-form.tsx');
const copy = JSON.parse(
  fs.readFileSync(path.join(root, 'lib/feedback-copy.json'), 'utf8'),
);
const { feedbackQuestionKeys } = compile('lib/feedback-questions.ts');
void test('the common feedback form exposes the same four optional five-grade questions in all five languages', () => {
  for (const [locale, labels] of Object.entries(copy)) {
    const html = renderToStaticMarkup(
      React.createElement(FeedbackForm, {
        locale,
        giftType: 'daruma',
        source: 'received',
      }),
    );
    assert.equal(
      (html.match(/class="feedback-rating"/g) || []).length,
      4,
      locale,
    );
    assert.equal((html.match(/type="radio"/g) || []).length, 23, locale);
    assert.equal(
      (html.match(/class="feedback-clear-rating"/g) || []).length,
      4,
      locale,
    );
    for (const key of feedbackQuestionKeys)
      assert.ok(html.includes(labels.questions[key]), locale + ' ' + key);
    const names = [...html.matchAll(/type="radio"[^>]*name="([^"]+)"/g)].map(
      (match) => match[1],
    );
    assert.equal(
      new Set(names).size,
      5,
      locale + ' independent question groups and category',
    );
    assert.match(
      html,
      /<button[^>]*type="submit"[^>]*disabled=""/,
      locale + ' empty initial form cannot submit',
    );
    assert.ok(
      !html.includes('required=""'),
      locale + ' optional scores and comment',
    );
  }
});
