import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEmailDocument, validateBlocks } from './emailBlocks.mjs';

test('manual sections preserve placement, alignment, text escaping and clickable images', () => {
    const blocks = [
        { type: 'text', text: 'Hello <customer>', align: 'right', spacing: 24, size: 20 },
        { type: 'images', images: [{ url: 'https://cdn.example.com/photo.jpg', alt: 'A "product"', link: 'https://shop.example.com' }], columns: 1, width: 75, align: 'center' },
        { type: 'button', text: 'Buy now', link: 'https://shop.example.com/buy' },
    ];
    assert.equal(validateBlocks(blocks), '');
    const html = buildEmailDocument(blocks);
    assert.ok(html.indexOf('Hello &lt;customer&gt;') < html.indexOf('photo.jpg'));
    assert.ok(html.indexOf('photo.jpg') < html.indexOf('Buy now'));
    assert.match(html, /text-align:right/);
    assert.match(html, /<a href="https:\/\/shop.example.com"><img/);
    assert.match(html, /width:75%/);
    assert.match(html, /\{\{unsubscribe_url\}\}/);
});

test('empty sections and unsafe URLs cannot be sent', () => {
    assert.ok(validateBlocks([]));
    assert.ok(validateBlocks([{ type: 'text', text: ' ' }]));
    assert.ok(validateBlocks([{ type: 'images', images: [] }]));
    assert.ok(validateBlocks([{ type: 'button', text: 'Click', link: 'javascript:alert(1)' }]));
    assert.ok(validateBlocks([{ type: 'images', images: [{ url: 'https://example.com/a.png', link: '/relative' }] }]));
});

test('multiple image rows retain empty cells and stack on mobile', () => {
    const html = buildEmailDocument([{ type: 'images', columns: 2, images: [1,2,3].map(n => ({ url: `https://example.com/${n}.png` })) }]);
    assert.equal((html.match(/<img /g) || []).length, 3);
    assert.equal((html.match(/class="image-cell"/g) || []).length, 4);
    assert.match(html, /display:block!important;width:100%!important/);
});

test('branded mode produces only body content for the existing header and footer', () => {
    const blocks = [{ type: 'text', text: 'Our offer', align: 'center' }];
    const body = buildEmailDocument(blocks, true);
    assert.match(body, /Our offer/);
    assert.doesNotMatch(body, /<!doctype|<html|<body|unsubscribe_url/i);
    assert.match(buildEmailDocument(blocks), /<!doctype html>/);
});

test('advanced positioning and sizing are reflected in email-safe markup', () => {
    const html = buildEmailDocument([
        { type: 'text', text: 'Offer', sectionWidth: 65, align: 'right', paddingTop: 0, paddingRight: 8, paddingBottom: 32, paddingLeft: 4, background: '#abcdef', borderWidth: 2, borderColor: '#112233', size: 28, lineHeight: 2, italic: true, underline: true, font: 'Georgia' },
        { type: 'images', images: [{ url: 'https://example.com/a.jpg', width: 50, height: 200, fit: 'contain' }], radius: 12, gap: 8 },
        { type: 'button', text: 'Read', link: 'https://example.com', buttonColor: '#123456', buttonTextColor: '#fedcba', radius: 20, buttonPaddingX: 40, buttonPaddingY: 18 },
    ]);
    assert.match(html, /padding:0px 8px 32px 4px;background:#abcdef/);
    assert.match(html, /width:65%;border:2px solid #112233/);
    assert.match(html, /font-size:28px;line-height:2;font-style:italic;text-decoration:underline/);
    assert.match(html, /width:50%;max-width:100%;height:200px;object-fit:contain/);
    assert.match(html, /background:#123456;color:#fedcba;padding:18px 40px;border-radius:20px/);
});
