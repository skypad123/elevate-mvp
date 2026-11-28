import * as WebBrowser from 'expo-web-browser'
import { Platform } from 'react-native'
import { openDownload } from '@/lib/download'

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }))
const openBrowserAsync = WebBrowser.openBrowserAsync as jest.Mock

const URL = 'https://files.elevate.test/classes/worksheet.pdf?sig=1'

beforeEach(() => {
  jest.clearAllMocks()
})

describe('openDownload, in the app', () => {
  it('awaits the link and opens it in the in-app browser', async () => {
    const link = jest.fn(async () => URL)
    await openDownload(link)
    expect(link).toHaveBeenCalledTimes(1)
    expect(openBrowserAsync).toHaveBeenCalledWith(URL)
  })
})

describe('openDownload, on the web', () => {
  let os: jest.ReplaceProperty<typeof Platform.OS>
  const open = jest.fn()
  const assign = jest.fn()
  const tab = () => ({ opener: {} as unknown, location: { replace: jest.fn() }, close: jest.fn() })

  beforeEach(() => {
    os = jest.replaceProperty(Platform, 'OS', 'web')
    open.mockReset()
    assign.mockReset()
    Object.defineProperty(window, 'open', { configurable: true, value: open })
    Object.defineProperty(window, 'location', { configurable: true, value: { assign } })
  })
  afterEach(() => {
    os.restore()
    Reflect.deleteProperty(window, 'open')
    Reflect.deleteProperty(window, 'location')
  })

  it('opens the tab before the link answers, then sends the tab to it', async () => {
    const opened = tab()
    open.mockReturnValue(opened)
    let answer: (url: string) => void = () => {}
    const link = () =>
      new Promise<string>((resolve) => {
        answer = resolve
      })
    const done = openDownload(link)
    expect(open).toHaveBeenCalledWith('about:blank', '_blank')
    expect(opened.opener).toBeNull()
    expect(opened.location.replace).not.toHaveBeenCalled()
    answer(URL)
    await done
    expect(opened.location.replace).toHaveBeenCalledWith(URL)
    expect(assign).not.toHaveBeenCalled()
    expect(openBrowserAsync).not.toHaveBeenCalled()
  })

  it('sends the page itself to the link when the browser gives no tab', async () => {
    open.mockReturnValue(null)
    await openDownload(async () => URL)
    expect(assign).toHaveBeenCalledWith(URL)
    expect(openBrowserAsync).not.toHaveBeenCalled()
  })

  it('closes the tab and passes the error on when the link fails', async () => {
    const opened = tab()
    open.mockReturnValue(opened)
    const failure = new Error('refused')
    await expect(openDownload(() => Promise.reject(failure))).rejects.toBe(failure)
    expect(opened.close).toHaveBeenCalledTimes(1)
    expect(opened.location.replace).not.toHaveBeenCalled()
  })
})
