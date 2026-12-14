import { nextTick, shallowRef, watch, type Ref } from 'vue'

// AG02 的对话框在桌面根节点下挂载。只隔离同级内容，保留教师栏的暂停和切班操作。
export function useDeskDialog(pane: Ref<HTMLElement | undefined>) {
  const dialog = shallowRef<HTMLElement | null>(null)
  watch(pane, (el, _, cleanup) => {
    const desk = el?.querySelector<HTMLElement>('.p3-desktop')
    if (!desk) return
    let opener: HTMLElement | null = null
    function sync() {
      if (!desk) return
      const next = desk.querySelector<HTMLElement>(':scope > .p3-modal-backdrop')
      if (dialog.value === next) return
      if (next && document.activeElement instanceof HTMLElement && desk.contains(document.activeElement)) {
        opener = document.activeElement
      }
      dialog.value = next
      for (const item of desk.children) {
        if (item instanceof HTMLElement && item !== next) item.inert = Boolean(next)
      }
      if (next) {
        const primary = next.querySelector<HTMLElement>('.p3-modal-foot .primary')
        const close = next.querySelector<HTMLElement>('.p3-modal-head button')
        const target = primary ?? close
        target?.focus({ preventScroll: true })
      } else {
        // 等带教组件的字段恢复完成，避免焦点被带到后台的上一个输入框。
        const target = opener
        opener = null
        void nextTick(() => {
          if (!dialog.value && target?.isConnected) target.focus({ preventScroll: true })
        })
      }
    }
    const observer = new MutationObserver(sync)
    observer.observe(desk, { childList: true })
    sync()
    cleanup(() => {
      observer.disconnect()
      dialog.value = null
    })
  }, { flush: 'post' })
  return dialog
}
