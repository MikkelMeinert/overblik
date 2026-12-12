// R2 (12 Dec): the six chips sit behind the label under the box. pick(page, "hus") opens the choices and taps one,
// as he does: focus the box, tap the label, tap the kind.
module.exports = async (page, kind) => {
  if (!(await page.isVisible('#cap-menu'))) { await page.focus('#cap'); await page.click('#cap-kind'); }
  await page.click('.capture .chip.' + kind);
};
