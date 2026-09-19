package cn.sanyu.app;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.lang.ref.WeakReference;
import java.util.Map;
import java.util.HashMap;
import java.util.Collections;

public class MainActivity extends Activity {
    static final String HOST="appassets.androidplatform.net";
    static WeakReference<MainActivity> current=new WeakReference<>(null);
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private String exportId, exportText, reminderId, reminderTime;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);current=new WeakReference<>(this);
        web=new WebView(this);setContentView(web);web.setBackgroundColor(Color.rgb(247,248,244));
        WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(true);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);settings.setSupportMultipleWindows(false);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web.addJavascriptInterface(new Bridge(),"SanyuAndroid");
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
                Uri url=request.getUrl();if(!HOST.equals(url.getHost()))return null;
                String path=url.getPath();if(path==null||path.equals("/"))path="/index.html";
                if(!"https".equals(url.getScheme())||!"GET".equals(request.getMethod())||path.contains("..")||path.contains("\\"))return failure();
                String mime=path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".txt")?"text/plain":path.endsWith(".webp")?"image/webp":path.endsWith(".png")?"image/png":path.endsWith(".jpg")||path.endsWith(".jpeg")?"image/jpeg":"text/html";
                Map<String,String> headers=new HashMap<>();headers.put("Cache-Control","no-cache");headers.put("X-Content-Type-Options","nosniff");
                try{return new WebResourceResponse(mime,"UTF-8",200,"OK",headers,getAssets().open(path.substring(1)));}catch(IOException e){return failure();}
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                Uri url=request.getUrl();if("https".equals(url.getScheme())&&HOST.equals(url.getHost()))return false;
                if(request.isForMainFrame()&&("https".equals(url.getScheme())||"http".equals(url.getScheme())))try{startActivity(new Intent(Intent.ACTION_VIEW,url));}catch(ActivityNotFoundException ignored){}
                return true;
            }
            @Override public void onPageFinished(WebView view,String url){if(HOST.equals(Uri.parse(url).getHost()))audioEvent(PlaybackService.snapshot());}
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
                if(fileCallback!=null)fileCallback.onReceiveValue(null);fileCallback=callback;
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json");intent.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/json","text/plain"});
                try{startActivityForResult(intent,42);}catch(ActivityNotFoundException e){fileCallback.onReceiveValue(null);fileCallback=null;}return true;
            }
        });
        web.loadUrl("https://"+HOST+"/");
    }
    private WebResourceResponse failure(){return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
    public static void audioEvent(JSONObject value){MainActivity a=current.get();if(a!=null&&!a.isDestroyed())a.runOnUiThread(()->a.web.evaluateJavascript("window.dispatchEvent(new CustomEvent('sanyu-audio',{detail:JSON.parse("+JSONObject.quote(value.toString())+")}));",null));}
    private void reply(String id,Object data,String error){
        try{JSONObject result=new JSONObject();if(error!=null)result.put("error",error);else result.put("data",data==null?JSONObject.NULL:data);
            String script="window.__sanyuNativeResult?.("+JSONObject.quote(id)+","+JSONObject.quote(result.toString())+");";
            runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript(script,null);});
        }catch(Exception ignored){}
    }
    public class Bridge {
        @JavascriptInterface public void request(String id,String method,String payload){runOnUiThread(()->{
            try{
                if(web.getUrl()==null||!HOST.equals(Uri.parse(web.getUrl()).getHost()))throw new Exception("页面不可用");
                JSONObject p=new JSONObject(payload);
                switch(method){
                    case "share":
                        startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,p.getString("text")),"分享一句"));reply(id,true,null);break;
                    case "exportBackup":
                        if(exportId!=null)throw new Exception("请先完成上一次保存");
                        exportId=id;exportText=p.getString("text");
                        if(exportText.length()>32*1024*1024){exportId=null;exportText=null;throw new Exception("备份过大");}
                        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE,p.getString("name")),41);break;
                    case "audioState":reply(id,PlaybackService.snapshot(),null);break;
                    case "appInfo":reply(id,new JSONObject().put("diagnostics",BuildConfig.DIAGNOSTICS).put("version",BuildConfig.VERSION_NAME),null);break;
                    case "diagnosticScreenAwake":
                        if(!BuildConfig.DIAGNOSTICS)throw new Exception("此构建没有检测入口");
                        if(p.optBoolean("enabled"))getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        reply(id,true,null);break;
                    case "resolveAudio":
                        JSONObject resolveTrack=p.getJSONObject("track");
                        new Thread(()->{try{AudioResolver.Resolved result=new AudioResolver(MainActivity.this).resolve(resolveTrack,new AudioResolver.Request(System.currentTimeMillis()+20000));reply(id,result.json(),null);}catch(Exception e){reply(id,null,"音源解析失败，请重试。");}},"sanyu-resolve").start();break;
                    case "play":
                        JSONObject track=p.getJSONObject("track");if(!track.getString("trackId").matches("[A-Za-z0-9]+"))throw new Exception("曲目无效");
                        long audioCommand=PlaybackService.userCommand();startForegroundService(new Intent(MainActivity.this,PlaybackService.class).setAction("play").putExtra("command",audioCommand).putExtra("track",track.toString()));reply(id,audioCommand,null);break;
                    case "pause":PlaybackService.userCommand();if(PlaybackService.instance!=null)PlaybackService.instance.pause();reply(id,true,null);break;
                    case "stop":PlaybackService.userCommand();if(PlaybackService.instance!=null)PlaybackService.instance.pause();stopService(new Intent(MainActivity.this,PlaybackService.class));reply(id,true,null);break;
                    case "seek":if(PlaybackService.instance!=null)PlaybackService.instance.seek(p.getDouble("time"));reply(id,true,null);break;
                    case "appearance":
                        boolean dark=p.optBoolean("dark");int color=Color.parseColor(dark?"#202722":"#f7f8f4");getWindow().setStatusBarColor(color);getWindow().setNavigationBarColor(color);
                        getWindow().getDecorView().setSystemUiVisibility(dark?0:android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);reply(id,true,null);break;
                    case "setReminder":
                        String time=p.getString("time");if(!time.matches("([01][0-9]|2[0-3]):[0-5][0-9]"))throw new Exception("提醒时间无效");
                        if(p.getBoolean("enabled")&&Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                            if(reminderId!=null)throw new Exception("请先完成通知权限选择");reminderId=id;reminderTime=time;requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},43);
                        }else{ReminderReceiver.configure(MainActivity.this,p.getBoolean("enabled"),time);reply(id,new JSONObject().put("enabled",p.getBoolean("enabled")),null);}break;
                    default:throw new Exception("不支持的操作");
                }
            }catch(Exception e){reply(id,null,e.getMessage()==null?"操作未完成":e.getMessage());}
        });}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==42&&fileCallback!=null){fileCallback.onReceiveValue(result==RESULT_OK&&data!=null&&data.getData()!=null?new Uri[]{data.getData()}:null);fileCallback=null;}
        if(request==41&&exportId!=null){
            String id=exportId,text=exportText;exportId=null;exportText=null;
            if(result!=RESULT_OK||data==null||data.getData()==null){reply(id,null,"已取消保存");return;}
            Uri uri=data.getData();new Thread(()->{try(OutputStream out=getContentResolver().openOutputStream(uri)){if(out==null)throw new IOException();out.write(text.getBytes(java.nio.charset.StandardCharsets.UTF_8));reply(id,true,null);}catch(Exception e){reply(id,null,"备份保存失败，请重试");}},"sanyu-backup").start();
        }
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==43&&reminderId!=null){String id=reminderId;reminderId=null;boolean granted=results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED;
            ReminderReceiver.configure(this,granted,reminderTime);try{reply(id,new JSONObject().put("enabled",granted),null);}catch(Exception ignored){}}
    }
    @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else moveTaskToBack(true);}
    @Override protected void onResume(){super.onResume();if(web!=null){web.onResume();audioEvent(PlaybackService.snapshot());}}
    @Override protected void onPause(){super.onPause();if(web!=null)web.onPause();}
    @Override protected void onDestroy(){if(current.get()==this)current.clear();if(fileCallback!=null)fileCallback.onReceiveValue(null);web.removeJavascriptInterface("SanyuAndroid");web.destroy();super.onDestroy();}
}
