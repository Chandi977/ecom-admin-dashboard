import test from 'node:test';
import assert from 'node:assert/strict';
import { imageRowHtml } from './imageRowHtml.mjs';

test('product strip places ten linked images in a single email-safe table row', () => {
    const html = imageRowHtml(Array.from({length:10}, (_, i) => ({src:`https://cdn.example.com/${i}.png`,alt:`Product ${i}`,href:`https://shop.example.com/${i}`})), 10, 8);
    assert.equal((html.match(/<tr>/g)||[]).length, 1);
    assert.equal((html.match(/<img /g)||[]).length, 10);
    assert.equal((html.match(/<a href=/g)||[]).length, 10);
    assert.match(html, /width="10%"/);
    assert.match(html, /padding:4px/);
    assert.doesNotMatch(html, /flex|grid|float/);
});

test('incomplete rows retain equal columns and escape image descriptions', () => {
    const html = imageRowHtml([1,2,3].map(i => ({src:`https://example.com/${i}.png`,alt:'"A" <B>'})), 2, 0, 'right');
    assert.equal((html.match(/<tr>/g)||[]).length, 2);
    assert.equal((html.match(/<td /g)||[]).length, 4);
    assert.match(html, /&quot;A&quot; &lt;B&gt;/);
    assert.match(html, /align="right"/);
});

test('supports one, two, three and more than ten images per row', () => {
    for (const count of [1, 2, 3, 11]) {
        const images = Array.from({ length: count }, (_, i) => ({ src: `https://example.com/${i}.png` }));
        const html = imageRowHtml(images, count);
        assert.equal((html.match(/<tr>/g) || []).length, 1);
        assert.equal((html.match(/<img /g) || []).length, count);
    }
});
