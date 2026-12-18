// Move only far enough to show the newly opened content above any fixed actions.
function reveal(page, selector, dock) {
  if (!page.createSelectorQuery || !wx.getWindowInfo) return
  const query = page.createSelectorQuery()
  query.select(selector).boundingClientRect()
  query.selectViewport().scrollOffset()
  if (dock) query.select(dock).boundingClientRect()
  query.exec(([box, viewport, bar]) => {
    if (!box || !viewport) return
    const bottom = bar ? bar.top : wx.getWindowInfo().windowHeight
    const offset = Math.min(box.bottom - bottom + 16, box.top - 12)
    if (offset > 0) wx.pageScrollTo({scrollTop:viewport.scrollTop + offset, duration:190})
  })
}
module.exports = reveal
