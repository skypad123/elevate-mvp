import * as WebBrowser from 'expo-web-browser'
import { Platform } from 'react-native'

/**
 * Opens a file whose short-lived link is fetched on demand, such as a class file
 * (docs/designs/scheduled-classes-materials.md, S9): in the in-app browser on a phone, in a new
 * tab on the web. `link` answers the URL; when it rejects, the error is rethrown for the caller
 * to word.
 *
 * On the web the tab is opened before the request, because a browser can refuse a tab opened
 * after an `await`. When the browser gives no tab, the page itself goes to the link: on AWS S3 the
 * link answers as an attachment, so the page stays where it is.
 */
export async function openDownload(link: () => Promise<string>): Promise<void> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const tab = window.open('about:blank', '_blank')
    if (tab) tab.opener = null
    let url: string
    try {
      url = await link()
    } catch (error) {
      tab?.close()
      throw error
    }
    if (tab) tab.location.replace(url)
    else window.location.assign(url)
    return
  }
  const url = await link()
  await WebBrowser.openBrowserAsync(url)
}
