package com.caio.mesaviva

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.WindowManager
import android.webkit.*
import org.json.JSONArray
import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.SocketTimeoutException

/**
 * Mesa Viva (celular): uma casca de navegador que acha a mesa sozinha no Wi-Fi.
 *
 * 1. Abre a tela "procura.html" (dentro do app), que pede pra procurar mesas.
 * 2. O app grita "MESAVIVA?" por broadcast UDP na porta 47830; o PC do mestre responde
 *    com o nome dele, a porta e as mesas abertas.
 * 3. Tocou numa mesa: abre o site do PC em tela cheia, com som liberado e tela sempre acesa.
 *
 * O site fala com o app por window.MesaVivaApp (vibrar, guardar quem é você, voltar pra lista).
 */
class MainActivity : Activity() {
    companion object {
        const val PORTA_ACHAR = 47830
        // As telas do próprio app são servidas num endereço https falso: a câmera (pro QR code)
        // só funciona em página "segura", e file:// não conta.
        const val HOST_APP = "app.mesaviva"
        const val PROCURA = "https://$HOST_APP/procura.html"
    }

    private lateinit var web: WebView
    private var escolhaArquivo: ValueCallback<Array<Uri>>? = null
    private val prefs by lazy { getSharedPreferences("mesaviva", Context.MODE_PRIVATE) }
    private var pedidoCamera: PermissionRequest? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        web = WebView(this)
        setContentView(web)
        web.setBackgroundColor(0xFF08070B.toInt())
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            setSupportZoom(false)
            userAgentString = "$userAgentString MesaVivaApp/${BuildConfig.VERSION_NAME}"
        }
        web.addJavascriptInterface(Ponte(), "MesaVivaApp")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                val u = req.url
                // a lista de mesas e o site do PC ficam aqui; o resto (links de fora) vai pro navegador
                if (u.host == HOST_APP || u.host == Uri.parse(prefs.getString("base", "") ?: "").host) return false
                if (u.scheme == "http" || u.scheme == "https") {
                    try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Exception) { }
                    return true
                }
                return true
            }
            override fun shouldInterceptRequest(view: WebView, req: WebResourceRequest): WebResourceResponse? {
                if (req.url.host != HOST_APP) return null
                val nome = (req.url.path ?: "").trimStart('/').ifEmpty { "procura.html" }
                if (nome.contains("..")) return null
                val tipo = when { nome.endsWith(".html") -> "text/html"; nome.endsWith(".js") -> "text/javascript"; else -> "application/octet-stream" }
                return try { WebResourceResponse(tipo, "utf-8", assets.open(nome)) } catch (_: Exception) { null }
            }
            override fun onReceivedError(view: WebView, req: WebResourceRequest, err: WebResourceError) {
                // o PC sumiu (desligou, mudou de rede): volta pra lista explicando
                if (req.isForMainFrame && req.url.host != HOST_APP) {
                    view.loadUrl("$PROCURA#erro")
                }
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            // câmera só pra tela de escanear QR code do próprio app
            override fun onPermissionRequest(req: PermissionRequest) {
                runOnUiThread {
                    if (req.origin.host != HOST_APP || !req.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) { req.deny(); return@runOnUiThread }
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) req.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                    else { pedidoCamera = req; requestPermissions(arrayOf(Manifest.permission.CAMERA), 8) }
                }
            }
            override fun onShowFileChooser(view: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                escolhaArquivo?.onReceiveValue(null)
                escolhaArquivo = cb
                return try { startActivityForResult(p.createIntent(), 7); true } catch (_: Exception) { escolhaArquivo = null; false }
            }
        }
        val link = intent?.data
        if (link != null && link.scheme == "mesaviva") abrirLink(link) else web.loadUrl(PROCURA)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.data?.let { if (it.scheme == "mesaviva") abrirLink(it) }
    }

    // mesaviva://192.168.0.10:3000/ABCDE
    private fun abrirLink(u: Uri) {
        val base = "http://${u.host}${if (u.port > 0) ":${u.port}" else ""}"
        val code = u.pathSegments.firstOrNull() ?: ""
        abrir(base, code)
    }

    private fun abrir(base: String, code: String) {
        prefs.edit().putString("base", base).putString("code", code).apply()
        web.loadUrl(base + "/" + if (code.isNotEmpty()) "#mesa-$code" else "")
    }

    override fun onRequestPermissionsResult(req: Int, perms: Array<out String>, res: IntArray) {
        if (req == 8) {
            val p = pedidoCamera; pedidoCamera = null
            if (res.firstOrNull() == PackageManager.PERMISSION_GRANTED) p?.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) else p?.deny()
        } else super.onRequestPermissionsResult(req, perms, res)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(req: Int, res: Int, data: Intent?) {
        if (req == 7) {
            escolhaArquivo?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data))
            escolhaArquivo = null
        } else super.onActivityResult(req, res, data)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val url = web.url ?: ""
        when {
            url.startsWith(PROCURA) -> super.onBackPressed()
            web.canGoBack() && !Regex("#mesa-[A-Z0-9]+$").containsMatchIn(url) -> web.goBack()
            else -> web.loadUrl("$PROCURA#lista")
        }
    }

    override fun onResume() { super.onResume(); web.onResume() }
    override fun onPause() { super.onPause(); web.onPause() }

    /** Procura mesas: broadcast em todas as redes e junta as respostas por ~1,2 s. */
    private fun procurar(): JSONArray {
        val achadas = LinkedHashMap<String, JSONObject>()
        val wifi = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        val trava = wifi.createMulticastLock("mesaviva").apply { setReferenceCounted(false); acquire() }
        try {
            DatagramSocket().use { s ->
                s.broadcast = true
                s.soTimeout = 250
                val msg = "MESAVIVA?".toByteArray()
                val alvos = mutableSetOf<InetAddress>(InetAddress.getByName("255.255.255.255"))
                alvos.addAll(broadcasts())
                val fim = System.currentTimeMillis() + 1200
                var proximoGrito = 0L
                val buf = ByteArray(4096)
                while (System.currentTimeMillis() < fim) {
                    if (System.currentTimeMillis() >= proximoGrito) {
                        for (a in alvos) try { s.send(DatagramPacket(msg, msg.size, a, PORTA_ACHAR)) } catch (_: Exception) { }
                        proximoGrito = System.currentTimeMillis() + 400
                    }
                    try {
                        val p = DatagramPacket(buf, buf.size)
                        s.receive(p)
                        val j = JSONObject(String(p.data, 0, p.length))
                        if (j.optInt("mesaviva") != 1) continue
                        val ip = p.address.hostAddress ?: continue
                        j.put("ip", ip)
                        j.put("base", "http://$ip:${j.optInt("porta", 3000)}")
                        achadas[ip] = j
                    } catch (_: SocketTimeoutException) { } catch (_: Exception) { }
                }
            }
        } catch (_: Exception) {
        } finally { try { trava.release() } catch (_: Exception) { } }
        return JSONArray(achadas.values)
    }

    private fun broadcasts(): List<InetAddress> {
        val out = mutableListOf<InetAddress>()
        try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            for (rede in cm.allNetworks) {
                val lp = cm.getLinkProperties(rede) ?: continue
                for (la in lp.linkAddresses) {
                    val a = la.address as? Inet4Address ?: continue
                    val b = a.address
                    val pref = la.prefixLength
                    var n = ((b[0].toInt() and 255) shl 24) or ((b[1].toInt() and 255) shl 16) or ((b[2].toInt() and 255) shl 8) or (b[3].toInt() and 255)
                    n = n or (if (pref >= 32) 0 else (-1 ushr pref))
                    out.add(InetAddress.getByAddress(byteArrayOf((n ushr 24).toByte(), (n ushr 16).toByte(), (n ushr 8).toByte(), n.toByte())))
                }
            }
        } catch (_: Exception) { }
        return out
    }

    private fun vibrador(): Vibrator? = try {
        if (Build.VERSION.SDK_INT >= 31) (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
        else @Suppress("DEPRECATION") (getSystemService(Context.VIBRATOR_SERVICE) as Vibrator)
    } catch (_: Exception) { null }

    inner class Ponte {
        @JavascriptInterface fun versao(): String = BuildConfig.VERSION_NAME

        /** Procura mesas na rede e devolve pro JS em achou(lista). */
        @JavascriptInterface fun procurar() {
            Thread {
                val r = this@MainActivity.procurar()
                runOnUiThread { web.evaluateJavascript("window.achou && achou(${r})", null) }
            }.start()
        }

        @JavascriptInterface fun abrir(base: String, code: String) {
            if (!Regex("^https?://[A-Za-z0-9.\\-]+(:\\d+)?$").matches(base)) return
            val c = code.uppercase().filter { it.isLetterOrDigit() }.take(8)
            runOnUiThread { this@MainActivity.abrir(base, c) }
        }

        @JavascriptInterface fun ultima(): String = JSONObject().put("base", prefs.getString("base", "")).put("code", prefs.getString("code", "")).toString()

        @JavascriptInterface fun lista() { runOnUiThread { web.loadUrl("$PROCURA#lista") } }

        /** Padrão em ms: espera, vibra, espera, vibra... */
        @JavascriptInterface fun vibrar(padrao: String) {
            val v = vibrador() ?: return
            val ms = padrao.split(',').mapNotNull { it.trim().toLongOrNull()?.coerceIn(0, 2000) }.take(20)
            if (ms.isEmpty()) return
            val arr = if (ms.size == 1) longArrayOf(0, ms[0]) else ms.toLongArray()
            try { v.vibrate(VibrationEffect.createWaveform(arr, -1)) } catch (_: Exception) { }
        }

        // Quem é você na mesa (id e chave da ficha). Fica guardado no app, pra não perder a ficha
        // se o computador do mestre mudar de IP (cada endereço novo seria um "site novo" pro navegador).
        @JavascriptInterface fun lerEu(): String = prefs.getString("eu", "") ?: ""
        @JavascriptInterface fun salvarEu(json: String) { if (json.length < 400) prefs.edit().putString("eu", json).apply() }
    }
}
