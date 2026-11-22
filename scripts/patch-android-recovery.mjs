// Idempotently patches Tauri v2 generated Android MainActivity.kt with a
// WebViewClient.onRenderProcessGone LMKD crash-recovery hook (Phase N6).

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const HOOK_MARKER = 'override fun onRenderProcessGone';

const RECOVERY_BLOCK = `
  override fun onWebViewCreate(webView: android.webkit.WebView) {
    super.onWebViewCreate(webView)
    val baseClient = webView.webViewClient
    webView.webViewClient = object : android.webkit.WebViewClient() {
      override fun shouldInterceptRequest(
        view: android.webkit.WebView?,
        request: android.webkit.WebResourceRequest?
      ): android.webkit.WebResourceResponse? = baseClient.shouldInterceptRequest(view, request)

      override fun shouldOverrideUrlLoading(
        view: android.webkit.WebView?,
        request: android.webkit.WebResourceRequest?
      ): Boolean = baseClient.shouldOverrideUrlLoading(view, request)

      override fun onPageStarted(
        view: android.webkit.WebView?,
        url: String?,
        favicon: android.graphics.Bitmap?
      ) = baseClient.onPageStarted(view, url, favicon)

      override fun onPageFinished(
        view: android.webkit.WebView?,
        url: String?
      ) = baseClient.onPageFinished(view, url)

      override fun onReceivedError(
        view: android.webkit.WebView?,
        request: android.webkit.WebResourceRequest?,
        error: android.webkit.WebResourceError?
      ) = baseClient.onReceivedError(view, request, error)

      override fun onRenderProcessGone(
        view: android.webkit.WebView?,
        detail: android.webkit.RenderProcessGoneDetail?
      ): Boolean {
        if (view != null) {
          android.util.Log.w("MochiAndroid", "WebView renderer gone; reloading active room safely")
          view.post { view.reload() }
          return true
        }
        return false
      }
    }
  }
`;

export function patchKotlinActivitySource(source) {
  if (source.includes(HOOK_MARKER)) {
    return { changed: false, source };
  }
  const classMatch = source.match(/class\s+MainActivity\s*:[^{]+\{/);
  if (!classMatch || classMatch.index === undefined) {
    throw new Error('Could not locate MainActivity class declaration in Kotlin source.');
  }
  const insertPos = classMatch.index + classMatch[0].length;
  const patched = source.slice(0, insertPos) + RECOVERY_BLOCK + source.slice(insertPos);
  return { changed: true, source: patched };
}

function findMainActivities(rootDir) {
  if (!fs.existsSync(rootDir)) return [];
  const hits = [];
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) hits.push(...findMainActivities(full));
    else if (entry.name === 'MainActivity.kt') hits.push(full);
  }
  return hits;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const androidRoot = path.resolve(
    process.argv[2] || path.join('mochi-native', 'src-tauri', 'gen', 'android')
  );
  const files = findMainActivities(androidRoot);
  if (files.length === 0) {
    console.error(`No MainActivity.kt found under ${androidRoot}; run 'tauri android init' first.`);
    process.exit(1);
  }
  for (const file of files) {
    const original = fs.readFileSync(file, 'utf8');
    const result = patchKotlinActivitySource(original);
    if (result.changed) {
      fs.writeFileSync(file, result.source);
      console.log(`Patched Android LMKD WebView recovery hook in ${file}`);
    } else {
      console.log(`Android recovery hook already present in ${file}`);
    }
  }
}
