'use strict';
window.TotiSettings = (() => {
const COPY_GROUPS = [
  ['Banner and Header', [
    ['edition', 'Header badge'], ['navPuzzle', 'Weekly puzzle link'], ['navRewards', 'Rewards link'],
    ['intro', 'Text above the title'], ['title', 'Page title'], ['description', 'Banner description for screen readers'],
    ['play', 'Banner link label'], ['stickerTop', 'Toti sticker top text'], ['stickerBottom', 'Toti sticker bottom text'],
  ]],
  ['Puzzle Card', [
    ['puzzleTitle', 'Card title'], ['piecesLabel', 'Piece count label'], ['verifyLabel', 'Phone verification heading'],
    ['requestCode', 'Request code button'], ['pinLabel', 'Verification code label'], ['verify', 'Verify number button'],
    ['orderLabel', 'Order code label'], ['unlock', 'Unlock piece button'], ['check', 'Check answer button'],
    ['weeklyRule', 'Weekly reward instructions'], ['couponLabel', 'Discount message heading'],
  ]],
  ['Rewards Card and Footer', [
    ['rewardsKicker', 'Text above the card title'], ['rewardsTitle', 'Rewards card title'],
    ['weeklyLabel', 'Weekly banner label'], ['weeklyDiscount', 'Weekly banner discount'], ['weeklyOrder', 'Weekly banner subtitle'],
    ['mealTitle', 'Monthly prize heading'], ['mealDescription', 'Monthly prize rules'], ['mealButton', 'Claim meals button'],
    ['weekPrize', 'Free week heading'], ['weekPrizeDescription', 'Free week rules'], ['weekPrizeEarned', 'Free week unlocked message'],
    ['footerBrand', 'Footer brand name'], ['footerNote', 'Footer note'],
  ]],
];

const COLOR_FIELDS = [
  ['brand', 'Primary and accent color', '#811A23'],
  ['light', 'Light brand color', '#DBCAB6'],
  ['pageText', 'Page text color', '#DBCAB6'],
  ['heroText', 'Banner text color', '#DBCAB6'],
  ['cardText', 'Card text color', '#811A23'],
  ['buttonText', 'Button text color', '#811A23'],
];

const SURFACES = [
  ['page', 'Page background', '#811A23'],
  ['banner', 'Main banner', '#DBCAB6'],
  ['bannerText', 'Banner text panel', '#811A23'],
  ['puzzle', 'Puzzle card', '#DBCAB6'],
  ['rewards', 'Rewards card', '#DBCAB6'],
  ['prize', 'Rewards banner', '#DBCAB6'],
  ['button', 'Primary buttons', '#DBCAB6'],
];

const IMAGE_FIELDS = [
  ['bannerDesktop', 'Main banner (desktop)', '2280 × 670 px'],
  ['bannerMobile', 'Main banner (mobile)', '732 × 840 px'],
  ['prizeDesktop', 'Rewards artwork (desktop)', '852 × 302 px'],
  ['prizeMobile', 'Rewards artwork (mobile)', '672 × 302 px'],
  ['puzzleAvatar', 'Toti avatar (circle)', '248 × 248 px'],
  ['pageTexture', 'Page background texture', '1920 × 1080 px'],
];

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const IMAGE_MAX_BYTES = 8 * 1024 * 1024;
const IMAGE_BATCH_BYTES = 24 * 1024 * 1024;
const IMAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const IMAGE_KEYS = new Set(IMAGE_FIELDS.map(([key]) => key));

const COPY_KEYS = new Set(COPY_GROUPS.flatMap(([, fields]) => fields.map(([key]) => key)));
const COLOR_KEYS = new Set(COLOR_FIELDS.map(([key]) => key));
const SURFACE_KEYS = new Set(SURFACES.map(([key]) => key));
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function cleanDesign(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid design');
  const design = { copy: {}, colors: {}, surfaces: {}, images: {} };
  const sections = Object.keys(design);
  if (Object.keys(value).some(key => !sections.includes(key))) throw new Error('Unknown section');
  for (const section of sections) {
    const entries = value[section] ?? {};
    if (typeof entries !== 'object' || Array.isArray(entries)) throw new Error('Invalid section');
    for (const [key, entry] of Object.entries(entries)) {
      // Retire previous reward text without discarding other saved design choices.
      if (section === 'copy' && ['medal', 'medalDescription', 'medalButton', 'giftDescription', 'gift', 'bonusDescription', 'giftEarned'].includes(key)) continue;
      if (section === 'copy' && COPY_KEYS.has(key) && typeof entry === 'string' && entry.length <= 220) {
        design.copy[key] = entry;
      } else if (section === 'colors' && COLOR_KEYS.has(key) && typeof entry === 'string' && HEX_COLOR.test(entry)) {
        design.colors[key] = entry;
      } else if (section === 'images' && IMAGE_KEYS.has(key) && typeof entry === 'string' && IMAGE_ID.test(entry)) {
        design.images[key] = entry;
      } else if (section === 'surfaces' && SURFACE_KEYS.has(key) && entry && typeof entry === 'object' &&
        typeof entry.start === 'string' && HEX_COLOR.test(entry.start)) {
        if (entry.mode === 'solid') design.surfaces[key] = { mode: 'solid', start: entry.start };
        else if (entry.mode === 'gradient' && typeof entry.end === 'string' && HEX_COLOR.test(entry.end) &&
          Number.isInteger(entry.angle) && entry.angle >= 0 && entry.angle <= 360) {
          design.surfaces[key] = { mode: 'gradient', start: entry.start, end: entry.end, angle: entry.angle };
        } else throw new Error('Invalid background');
      } else throw new Error('Invalid design field');
    }
  }
  return design;
}

return { COPY_GROUPS, COLOR_FIELDS, SURFACES, IMAGE_FIELDS, IMAGE_TYPES, IMAGE_MAX_BYTES, IMAGE_BATCH_BYTES, IMAGE_ID, cleanDesign };
})();
