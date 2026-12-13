/* oxlint-disable typescript/no-require-imports -- Check the user-facing result/action order in the actual Home JSX. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript');
const file = path.resolve(__dirname, '../app/page.tsx'),
  text = fs.readFileSync(file, 'utf8'),
  tree = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
let result, title, inputHeading;
const outputs = [];
function visit(node) {
  if (ts.isJsxElement(node)) {
    const start = node.openingElement,
      attrs = start.attributes.properties.filter(ts.isJsxAttribute);
    if (
      start.tagName.getText(tree) === 'section' &&
      attrs.some(
        (a) =>
          a.name.getText(tree) === 'className' &&
          a.initializer?.getText(tree).includes('result-screen'),
      )
    )
      result = node.getText(tree);
    if (
      start.tagName.getText(tree) === 'h1' &&
      attrs.some(
        (a) =>
          a.name.getText(tree) === 'id' &&
          a.initializer?.getText(tree).includes('gift-input-heading'),
      )
    ) {
      title = start.getText(tree);
      inputHeading = node.parent.getText(tree);
    }
    if (
      start.tagName.getText(tree) === 'output' &&
      node.children.some(
        (child) =>
          ts.isJsxExpression(child) &&
          child.expression?.getText(tree) === 't[loading]',
      )
    )
      outputs.push(start.getText(tree));
  }
  ts.forEachChild(node, visit);
}
visit(tree);
void test('the input back button sits beside one visible, focusable gift heading while floating busy messages remain hidden', () => {
  assert.doesNotMatch(title, /sr-only/);
  assert.match(title, /tabIndex=\{-1\}/);
  assert.match(inputHeading, /minimum-make-heading back-title-row/);
  assert.ok(
    inputHeading.indexOf('className="back"') < inputHeading.indexOf('<h1'),
  );
  assert.ok(outputs.length);
  for (const output of outputs) assert.match(output, /className="sr-only"/);
  assert.match(text, /className="error feedback" role="alert"/);
});
void test('creation result puts the compact explanation before Give and same-recipient gifts, without artwork download or feedback', () => {
  assert.ok(result);
  assert.doesNotMatch(
    result,
    /FeedbackButton|result-feedback|giftSummary\(|result-footer|at\.replaySound/,
  );
  const summary =
    result.indexOf('<GiftSummary') >= 0
      ? result.indexOf('<GiftSummary')
      : result.indexOf('<GiftCulture');
  const give = result.indexOf('void share()'),
    another = result.indexOf('same-recipient-gifts');
  assert.ok(summary >= 0 && summary < give && give < another);
  assert.doesNotMatch(result, /download\(image|musubi\.png/);
  if (result.includes('<GiftCulture'))
    assert.match(result, /<GiftCulture\s+compactSummary/);
  assert.match(result, /onClick=\{\(\) => void anotherGift\(next\)\}/);
});

void test('gift selection has no redundant visible heading, and the completed result has no leading edit button', () => {
  if (text.includes('className="country-screen"'))
    assert.match(text, /<h1 className="sr-only">\{ui\.choose\}<\/h1>/);
  else {
    const picker = fs.readFileSync(
      path.resolve(__dirname, '../components/japan-gift-picker.tsx'),
      'utf8',
    );
    assert.doesNotMatch(picker, /<h1(?:\s|>)/);
    assert.match(picker, /aria-label=\{t\.change\}/);
  }
  assert.doesNotMatch(result, /className="back"/);
});
