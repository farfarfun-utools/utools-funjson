import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import App from '../src/App.vue'
import RepairReview from '../src/components/RepairReview.vue'
import { createDefaultWorkspace, createTab, loadWorkspace, pushTabHistory, saveWorkspace } from '../src/lib/storage'

function setupMockStorage() {
  const store = new Map<string, string>()
  const mockStorage: Storage = {
    get length() {
      return store.size
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key)
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value))
    },
  }
  vi.stubGlobal('localStorage', mockStorage)
  Object.defineProperty(window, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  })
}

describe('App.vue workbench integration', () => {
  beforeEach(() => {
    setupMockStorage()
    document.documentElement.removeAttribute('data-theme')
  })

  afterEach(() => {
    delete window.utools
    delete window.funjson
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('renders initial workbench and registers all 3 uTools AI tools on mount', () => {
    const registered: string[] = []
    window.utools = {
      registerTool: (name) => {
        registered.push(name)
      },
    }

    const wrapper = mount(App)
    expect(wrapper.find('.brand-name').text()).toBe('JSON工坊')
    expect(wrapper.find('[data-testid="code-editor-host"]').exists()).toBe(true)
    expect(registered).toEqual(['format_json', 'query_jsonpath', 'json_to_types'])
    wrapper.unmount()
  })

  it('switches across all 5 workbench views cleanly (code, tree, columns, table, diff)', async () => {
    const wrapper = mount(App)

    await wrapper.get('[data-testid="view-tree"]').trigger('click')
    expect(wrapper.find('[data-testid="tree-view"]').exists()).toBe(true)

    await wrapper.get('[data-testid="view-columns"]').trigger('click')
    expect(wrapper.find('[data-testid="column-view"]').exists()).toBe(true)

    await wrapper.get('[data-testid="view-table"]').trigger('click')
    expect(wrapper.find('[data-testid="table-view"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="table-view"] table').exists()).toBe(true)

    await wrapper.get('[data-testid="view-diff"]').trigger('click')
    expect(wrapper.find('[data-testid="diff-view"]').exists()).toBe(true)

    await wrapper.get('[data-testid="view-code"]').trigger('click')
    expect(wrapper.find('[data-testid="code-editor-host"]').exists()).toBe(true)

    // Toggle JSONPath bar in code view
    await wrapper.get('[data-testid="toggle-jsonpath-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="jsonpath-drawer"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="jsonpath-output"]').text()).toContain('Alice Chen')

    wrapper.unmount()
  })

  it('expands all 4 JSON tools directly in the workspace sidebar and executes them (repair, types, jsonpath, naming)', async () => {
    const wrapper = mount(App)

    // All 5 views and 4 tools are directly accessible in the primary sidebar without nested wrappers
    expect(wrapper.find('[data-testid="ws-workbench-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="ws-toolbox-btn"]').exists()).toBe(false)

    // Types tool
    await wrapper.get('[data-testid="tool-btn-types"]').trigger('click')
    expect(wrapper.find('[data-testid="toolbox-view"]').exists()).toBe(true)
    expect(wrapper.find('.tool-rail').exists()).toBe(false)
    expect(wrapper.find('[data-testid="tool-panel-types"]').exists()).toBe(true)
    const tsOut = (wrapper.get('[data-testid="types-output"]').element as HTMLTextAreaElement).value
    expect(tsOut).toContain('export interface UserPayload')

    // Repair tool
    await wrapper.get('[data-testid="tool-btn-repair"]').trigger('click')
    expect(wrapper.find('[data-testid="tool-panel-repair"]').exists()).toBe(true)
    const repairOut = (wrapper.get('[data-testid="repair-output"]').element as HTMLTextAreaElement).value
    expect(repairOut).toContain('"name": "FunJSON"')

    // JSONPath tool
    await wrapper.get('[data-testid="tool-btn-jsonpath"]').trigger('click')
    expect(wrapper.find('[data-testid="tool-panel-jsonpath"]').exists()).toBe(true)
    const jpOut = (wrapper.get('[data-testid="jsonpath-tool-output"]').element as HTMLTextAreaElement).value
    expect(jpOut).toContain('Alice Chen')

    // Naming tool
    await wrapper.get('[data-testid="tool-btn-naming"]').trigger('click')
    expect(wrapper.find('[data-testid="tool-panel-naming"]').exists()).toBe(true)
    const namingOut = (wrapper.get('[data-testid="naming-output"]').element as HTMLTextAreaElement).value
    expect(namingOut).toContain('"firstName"')
    expect(namingOut).toContain('"keep_raw"')

    // Switch back to Code view directly from the sidebar
    await wrapper.get('[data-testid="view-code"]').trigger('click')
    expect(wrapper.find('[data-testid="toolbox-view"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="code-editor-host"]').exists()).toBe(true)

    wrapper.unmount()
  })

  it('renders recursive nested tables in TableView with inline expand/collapse and JSONPath breadcrumb', async () => {
    const wrapper = mount(App)

    await wrapper.get('[data-testid="view-table"]').trigger('click')
    expect(wrapper.find('[data-testid="table-view"]').exists()).toBe(true)
    // Root table + auto-expanded metadata & users sub-tables
    expect(wrapper.findAll('[data-testid="table-view"] table').length).toBeGreaterThanOrEqual(3)
    expect(wrapper.get('[data-testid="table-selected-path"]').text()).toBe('$')

    // Expand users[0].profile inline & check JSONPath breadcrumb updates
    await wrapper.get('[data-table-path="root.users[0].profile"]').trigger('click')
    expect(wrapper.get('[data-testid="table-selected-path"]').text()).toBe('$.users[0].profile')
    expect(wrapper.get('[data-testid="table-view"]').text()).toContain('Shanghai')
    expect(wrapper.get('[data-testid="table-view"]').text()).toContain('Platform')

    // Collapse all collapses back to single root table
    await wrapper.get('[data-testid="table-collapse-all"]').trigger('click')
    expect(wrapper.findAll('[data-testid="table-view"] table')).toHaveLength(1)

    // Expand all expands all nested sub-tables
    await wrapper.get('[data-testid="table-expand-all"]').trigger('click')
    expect(wrapper.findAll('[data-testid="table-view"] table').length).toBeGreaterThanOrEqual(8)

    wrapper.unmount()
  })

  it('creates, switches, and closes tabs in multi-tab bar', async () => {
    const wrapper = mount(App)
    expect(wrapper.findAll('[role="tab"]')).toHaveLength(1)

    await wrapper.get('[data-testid="new-tab-btn"]').trigger('click')
    expect(wrapper.findAll('[role="tab"]')).toHaveLength(2)

    // Switch back to first tab
    const tabs = wrapper.findAll('[role="tab"]')
    await tabs[0].trigger('click')
    expect(tabs[0].attributes('aria-selected')).toBe('true')

    expect(wrapper.get('[role="tablist"]').find('[data-testid="new-tab-btn"]').exists()).toBe(false)
    await tabs[0].trigger('keydown', { key: 'ArrowLeft' })
    expect(tabs[1].attributes('aria-selected')).toBe('true')
    await tabs[1].trigger('keydown', { key: 'Home' })
    expect(tabs[0].attributes('tabindex')).toBe('0')

    // Close second tab
    await tabs[1].find('.tab-close').trigger('click')
    expect(wrapper.findAll('[role="tab"]')).toHaveLength(1)

    wrapper.unmount()
  })

  it('toggles theme and interface locale', async () => {
    const wrapper = mount(App)

    // Cycle theme: system -> light -> dark
    await wrapper.get('[data-testid="theme-btn"]').trigger('click')
    expect(document.documentElement.dataset.theme).toBe('light')
    await wrapper.get('[data-testid="theme-btn"]').trigger('click')
    expect(document.documentElement.dataset.theme).toBe('dark')

    // Toggle locale zh-CN -> en
    await wrapper.get('[data-testid="locale-toggle-btn"]').trigger('click')
    expect(wrapper.find('.brand-name').text()).toBe('FunJSON')

    // Open Settings modal and switch back to zh-CN
    await wrapper.get('[data-testid="settings-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="settings-modal"]').exists()).toBe(true)
    await wrapper.get('[data-testid="locale-zh-btn"]').trigger('click')
    expect(wrapper.find('.brand-name').text()).toBe('JSON工坊')

    wrapper.unmount()
  })

  it('handles window.funjson.onEnter for json-regex and json-over payloads', async () => {
    let enterHandler: ((action: { code: string; type: string; payload: unknown }) => void) | null = null
    window.funjson = {
      onEnter(cb) {
        enterHandler = cb
        return () => {
          enterHandler = null
        }
      },
      openFile: () => null,
      readEntryFiles: () => [],
      saveFile: () => false,
    }

    const wrapper = mount(App)
    expect(enterHandler).toBeTypeOf('function')

    // json-regex auto-formats and opens a new tab since welcome tab already has content
    enterHandler!({
      code: 'json-regex',
      type: 'regex',
      payload: '{"service":"order-api","count":3}',
    })
    await nextTick()
    expect(wrapper.findAll('[role="tab"]')).toHaveLength(2)
    expect(wrapper.findAll('[role="tab"]')[1].text()).toContain('order-api')

    // json-over detects NDJSON and opens another tab
    enterHandler!({
      code: 'json-over',
      type: 'over',
      payload: '{"id":1,"ok":true}\n{"id":2,"ok":false}\n',
    })
    await nextTick()
    expect(wrapper.findAll('[role="tab"]')).toHaveLength(3)
    expect(wrapper.findAll('[role="tab"]')[2].text()).toContain('NDJSON')

    wrapper.unmount()
  })

  it('round trips full documents, both panes and large snapshots, without compacting on quota failure', async () => {
    const state = createDefaultWorkspace()
    for (const length of [250000, 250001, 260008]) {
      const content = JSON.stringify('x'.repeat(length - 2))
      state.tabs[0] = pushTabHistory(createTab({ content, diffRight: content + '🙂' }))
      expect(saveWorkspace(state)).toBe(true)
      expect(loadWorkspace().tabs[0]).toEqual(state.tabs[0])
    }
    const original = loadWorkspace()
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('quota') })
    expect(saveWorkspace(createDefaultWorkspace())).toBe(false)
    expect(loadWorkspace()).toEqual(original)
    const wrapper = mount(App)
    await wrapper.get('[data-testid="new-tab-btn"]').trigger('click')
    window.dispatchEvent(new Event('pagehide'))
    await flushPromises()
    expect(wrapper.text()).toContain('工作区未保存')
    wrapper.unmount()
    expect(loadWorkspace()).toEqual(original)
  })

  it('does not replace an unreadable workspace with a demo', async () => {
    localStorage.setItem('funjson.workspace.v1', '{bad')
    const wrapper = mount(App)
    await wrapper.get('[data-testid="new-tab-btn"]').trigger('click')
    wrapper.unmount()
    expect(localStorage.getItem('funjson.workspace.v1')).toBe('{bad')
  })

  it.each(['switch', 'edit', 'close', 'apply'])('reviews a delayed repair safely on %s', async (action) => {
    const state = createDefaultWorkspace()
    state.settings.ai.provider = 'utools-ai'
    state.tabs = [createTab({ id: 'a', content: '{bad}' }), createTab({ id: 'b', content: '{"b":2}' })]
    state.activeTabId = 'a'
    saveWorkspace(state)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    let reply!: (text: string) => void
    window.utools = { ai: () => new Promise<string>(resolve => { reply = resolve }) }
    const wrapper = mount(App)
    const click = (id: string) => wrapper.get('[data-testid="' + id + '"]').trigger('click')
    await click('btn-repair')
    if (action === 'switch') await click('tab-b')
    if (action === 'close') await wrapper.get('[data-testid="tab-a"] .tab-close').trigger('click')
    if (action === 'edit') {
      await click('view-diff')
      await wrapper.get('[aria-label="Diff left input"]').setValue('{"new":1}')
    }
    reply('{"a":1}')
    await flushPromises()
    if (action !== 'apply') await click('review-open')
    expect(wrapper.get('[data-testid="review-apply"]').attributes('disabled') !== undefined).toBe(action !== 'apply')
    await click(action === 'apply' ? 'review-apply' : 'review-copy')
    wrapper.unmount()
    const tabs = loadWorkspace().tabs
    expect(tabs.find(x => x.id === 'b')?.content).toBe('{"b":2}')
    const original = tabs.find(x => x.id === 'a')
    if (action === 'apply') {
      expect(original?.history[0].content).toBe('{bad}')
      expect(JSON.parse(original!.content)).toEqual({ a: 1 })
    } else {
      expect(original?.content).toBe(action === 'close' ? undefined : action === 'switch' ? '{bad}' : '{"new":1}')
      expect(JSON.parse(tabs.at(-1)!.content)).toEqual({ a: 1 })
    }
  })

  it('keeps unchecked changes and rejects invalid partial JSON', async () => {
    const w = mount(RepairReview, { props: { input: '{\n"a": 1,\n"b":\n}', output: '{\n"a": 2,\n"b": 3\n}', locale: 'zh-CN', title: 'test', canApply: true } })
    const inputs = w.findAll('input')
    await inputs[0].setValue(false)
    await w.get('[data-testid="review-apply"]').trigger('click')
    expect(JSON.parse(w.emitted('accept')![0][0] as string)).toEqual({ a: 1, b: 3 })
    await inputs[1].setValue(false)
    expect(w.get('[data-testid="review-apply"]').attributes('disabled')).toBeDefined()
    w.unmount()
  })
})
