package com.miller.claqueta;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;

/** Claqueta dentro de una app: muestra la web y le da micrófono, archivos, guardado y actualización. */
public class Principal extends Activity {
    private static final String SITIO = "https://miller1313.github.io", INICIO = SITIO + "/claqueta/", APK = INICIO + "app/Claqueta.apk";
    private static final int ELEGIR = 1, MICROFONO = 2, ALMACEN = 3;
    private static Principal viva;

    private WebView web;
    private ValueCallback<Uri[]> elegidos;
    private PermissionRequest pedido;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        viva = this;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); // crear un video o leer el guion tarda sin tocar la pantalla
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.tiza));
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.addJavascriptInterface(new Puente(), "ClaquetaApp");
        web.setWebViewClient(new Paginas());
        web.setWebChromeClient(new Ventanas());
        if (b == null || web.restoreState(b) == null) web.loadUrl(INICIO);
        if (Build.VERSION.SDK_INT < 29 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, ALMACEN);
    }

    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
    @Override protected void onDestroy() { if (viva == this) viva = null; web.destroy(); super.onDestroy(); }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }

    static void avisarActualizacion(String texto) {
        Principal p = viva;
        if (p != null) p.runOnUiThread(() -> p.web.evaluateJavascript("window.claquetaActualizacion&&claquetaActualizacion(" + org.json.JSONObject.quote(texto) + ")", null));
    }

    private class Paginas extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!r.isForMainFrame() || u.toString().startsWith(INICIO)) return false;
            if ("https".equals(u.getScheme()) || "http".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* sin navegador */ }
            return true; // lo de afuera se abre en el navegador
        }
        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (!r.isForMainFrame()) return;
            v.loadDataWithBaseURL(INICIO, "<meta name=viewport content='width=device-width'><body style='margin:0;height:100vh;display:grid;place-content:center;gap:16px;text-align:center;font:18px sans-serif;background:#eef1f8;color:#182038;padding:24px;box-sizing:border-box'><b style='font-size:26px'>No hay conexión</b>Claqueta necesita internet para abrir.<button style='font:600 18px sans-serif;padding:16px;border:0;border-radius:12px;background:#ffd23f' onclick=\"location.replace('" + INICIO + "')\">Reintentar</button>", "text/html", "utf-8", null);
        }
    }

    private class Ventanas extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest r) {
            runOnUiThread(() -> {
                boolean microfono = false; for (String x : r.getResources()) microfono |= PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x);
                if (!microfono || !(SITIO + "/").equals(r.getOrigin().toString()) && !SITIO.equals(r.getOrigin().toString())) { r.deny(); return; }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); return; }
                if (pedido != null) pedido.deny();
                pedido = r; requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MICROFONO);
            });
        }
        @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (pedido == r) pedido = null; }
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> alElegir, FileChooserParams p) {
            if (elegidos != null) elegidos.onReceiveValue(null);
            elegidos = alElegir;
            List<String> tipos = new ArrayList<>();
            for (String t : p.getAcceptTypes()) for (String x : t.split(",")) { x = x.trim(); if (x.isEmpty()) continue; if (!x.contains("/")) { tipos.clear(); tipos.add("*/*"); break; } tipos.add(x); }
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(tipos.size() == 1 ? tipos.get(0) : "*/*");
            if (tipos.size() > 1 && !tipos.contains("*/*")) i.putExtra(Intent.EXTRA_MIME_TYPES, tipos.toArray(new String[0]));
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try { startActivityForResult(Intent.createChooser(i, "Elegir archivo"), ELEGIR); } catch (ActivityNotFoundException e) { elegidos = null; return false; }
            return true;
        }
    }

    @Override public void onRequestPermissionsResult(int n, String[] permisos, int[] r) {
        if (n != MICROFONO || pedido == null) return;
        if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) pedido.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else pedido.deny();
        pedido = null;
    }

    @Override protected void onActivityResult(int n, int resultado, Intent d) {
        if (n != ELEGIR || elegidos == null) return;
        Uri[] l = null;
        if (resultado == RESULT_OK && d != null) {
            ClipData c = d.getClipData();
            if (c != null && c.getItemCount() > 0) { l = new Uri[c.getItemCount()]; for (int i = 0; i < l.length; i++) l[i] = c.getItemAt(i).getUri(); }
            else if (d.getData() != null) l = new Uri[]{d.getData()};
        }
        elegidos.onReceiveValue(l); elegidos = null;
    }

    /** Lo que la web puede pedirle a la app (ver apk.js). */
    private class Puente {
        private OutputStream salida; private Uri destino; private String tipo;

        @JavascriptInterface public int version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
        }
        @JavascriptInterface public synchronized boolean abrir(String nombre, String mime) {
            soltar();
            try {
                ContentValues v = new ContentValues(); tipo = "video/mp4";
                String limpio = nombre.replaceAll("[^\\w .()-]", "_"); if (!limpio.endsWith(".mp4")) limpio += ".mp4";
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, limpio); v.put(MediaStore.MediaColumns.MIME_TYPE, tipo);
                if (Build.VERSION.SDK_INT >= 29) { v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Claqueta"); v.put(MediaStore.MediaColumns.IS_PENDING, 1); }
                else { File c = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "Claqueta"); c.mkdirs(); v.put(MediaStore.MediaColumns.DATA, new File(c, System.currentTimeMillis() + "-" + limpio).getPath()); }
                destino = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
                salida = getContentResolver().openOutputStream(destino);
                return salida != null;
            } catch (Exception e) { soltar(); return false; }
        }
        @JavascriptInterface public synchronized boolean trozo(String base64) {
            try { salida.write(Base64.decode(base64, Base64.DEFAULT)); return true; } catch (Exception e) { soltar(); return false; }
        }
        @JavascriptInterface public synchronized boolean cerrar(boolean compartir) {
            try {
                salida.close(); salida = null; Uri u = destino; destino = null;
                if (Build.VERSION.SDK_INT >= 29) { ContentValues v = new ContentValues(); v.put(MediaStore.MediaColumns.IS_PENDING, 0); getContentResolver().update(u, v, null, null); }
                if (compartir) {
                    Intent i = new Intent(Intent.ACTION_SEND).setType(tipo).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri("", u));
                    runOnUiThread(() -> startActivity(Intent.createChooser(i, "Compartir video")));
                }
                return true;
            } catch (Exception e) { soltar(); return false; }
        }
        /** Cierra y borra un guardado que quedó a medias. */
        private void soltar() {
            try { if (salida != null) salida.close(); } catch (Exception e) { /* ya cerrado */ }
            ContentResolver c = getContentResolver(); if (destino != null) try { c.delete(destino, null, null); } catch (Exception e) { /* ya no existe */ }
            salida = null; destino = null;
        }

        /** Baja el APK de la web de Claqueta y se lo pasa a Android. Solo se instala si tiene la misma firma. */
        @JavascriptInterface public void actualizar() {
            if (!getPackageManager().canRequestPackageInstalls()) {
                runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))));
                avisarActualizacion("Permite instalar desde Claqueta y vuelve a tocar Actualizar."); return;
            }
            new Thread(() -> {
                PackageInstaller ins = getPackageManager().getPackageInstaller(); int id = -1;
                try {
                    HttpURLConnection h = (HttpURLConnection) new URL(APK + "?t=" + System.currentTimeMillis()).openConnection(); h.setConnectTimeout(20000); h.setReadTimeout(30000);
                    if (h.getResponseCode() != 200) throw new Exception("HTTP " + h.getResponseCode());
                    PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL); p.setAppPackageName(getPackageName());
                    id = ins.createSession(p);
                    try (PackageInstaller.Session s = ins.openSession(id)) {
                        try (InputStream e = h.getInputStream(); OutputStream o = s.openWrite("claqueta", 0, -1)) { byte[] b = new byte[65536]; int n; while ((n = e.read(b)) > 0) o.write(b, 0, n); s.fsync(o); }
                        int marca = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                        s.commit(PendingIntent.getBroadcast(Principal.this, id, new Intent(Principal.this, Instalacion.class), marca).getIntentSender());
                    }
                } catch (Exception e) { if (id >= 0) try { ins.abandonSession(id); } catch (Exception x) { /* ya cerrada */ } avisarActualizacion("No se pudo descargar la actualización. Revisa tu internet."); }
            }).start();
        }
    }
}
