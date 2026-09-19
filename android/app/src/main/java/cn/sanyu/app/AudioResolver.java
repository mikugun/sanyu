package cn.sanyu.app;

import android.content.Context;
import org.json.*;
import javax.net.ssl.HttpsURLConnection;
import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

/** Minimal anonymous adapters, derived from the pinned MIT Meting interface shapes.
 * References/licenses are in content/review/upstream. No account or remote plugin code.
 */
final class AudioResolver {
    static class Request {
        final long deadline; volatile boolean cancelled; volatile HttpsURLConnection connection;
        Request(long deadline){this.deadline=deadline;}
        void cancel(){cancelled=true;HttpsURLConnection c=connection;if(c!=null)c.disconnect();}
        void check() throws IOException {if(cancelled||System.currentTimeMillis()>=deadline)throw new IOException("音源连接超时，请重试。");}
    }
    static final class Resolved {
        final String url,provider,recordingId; final long expiresAt; final Map<String,String> headers=Collections.emptyMap();
        Resolved(String url,String provider,String recordingId,long expiresAt){this.url=url;this.provider=provider;this.recordingId=recordingId;this.expiresAt=expiresAt;}
        JSONObject json() throws JSONException {return new JSONObject().put("url",url).put("provider",provider).put("recordingId",recordingId).put("expiresAt",expiresAt).put("headers",new JSONObject());}
    }
    private final Set<String> audiusHosts=new HashSet<>();
    AudioResolver(Context context){
        try(InputStream in=context.getAssets().open("media-policy.json")){JSONArray hosts=new JSONObject(read(in,200000,null)).getJSONArray("audiusHosts");for(int i=0;i<hosts.length();i++)audiusHosts.add(hosts.getString(i));}catch(Exception ignored){}
        audiusHosts.add("api.audius.co");
    }
    static boolean under(String host,String domain){return host.equals(domain)||host.endsWith("."+domain);}
    boolean allowed(String value,String provider) {
        try{URI u=new URI(value);String h=u.getHost();if(!"https".equals(u.getScheme())||h==null||u.getRawUserInfo()!=null||(u.getPort()!=-1&&u.getPort()!=443))return false;
            switch(provider){case "netease":return under(h,"music.126.net")||h.equals("music.163.com");case "tencent":return under(h,"qqmusic.qq.com")||h.equals("u.y.qq.com")||h.equals("c.y.qq.com");case "kuwo":return under(h,"kuwo.cn");case "audius":return audiusHosts.contains(h);default:return false;}
        }catch(Exception e){return false;}
    }
    private HttpsURLConnection open(String address,String provider,Request request) throws Exception {
        request.check();if(!allowed(address,provider))throw new IOException("音源地址未通过校验。");
        HttpsURLConnection c=(HttpsURLConnection)new URL(address).openConnection();request.connection=c;c.setInstanceFollowRedirects(false);
        int remaining=(int)Math.max(1,Math.min(8000,request.deadline-System.currentTimeMillis()));c.setConnectTimeout(remaining);c.setReadTimeout(remaining);
        c.setRequestProperty("User-Agent","Mozilla/5.0");return c;
    }
    private JSONObject json(String address,String provider,String body,Request req) throws Exception {
        HttpsURLConnection c=open(address,provider,req);
        try{if(body!=null){c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/x-www-form-urlencoded");c.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));}
            if(c.getResponseCode()!=200)throw new IOException("音源服务暂时不可用，请重试。");return new JSONObject(read(c.getInputStream(),2000000,req));
        }finally{c.disconnect();}
    }
    private JSONObject netease(String path,JSONObject data,Request req) throws Exception {
        String text=data.toString(),message="nobody"+path+"use"+text+"md5forencrypt",md5=hex(MessageDigest.getInstance("MD5").digest(message.getBytes(StandardCharsets.UTF_8)));
        Cipher cipher=Cipher.getInstance("AES/ECB/PKCS5Padding");cipher.init(Cipher.ENCRYPT_MODE,new SecretKeySpec("e82ckenh8dichen8".getBytes(StandardCharsets.UTF_8),"AES"));
        String params=hex(cipher.doFinal((path+"-36cd479b6b5-"+text+"-36cd479b6b5-"+md5).getBytes(StandardCharsets.UTF_8))).toUpperCase(Locale.ROOT);
        return json("https://music.163.com"+path.replace("/api/","/eapi/"),"netease","params="+params,req);
    }
    Resolved resolve(JSONObject track,Request req) throws Exception {
        String provider=track.getString("provider"),id=track.getString("trackId");if(!id.matches("[A-Za-z0-9]{1,80}"))throw new IOException("曲目身份无效。");
        String address;long expires=System.currentTimeMillis()+300000;
        switch(provider){
            case "netease": {
                if(!id.matches("[0-9]+"))throw new IOException("曲目身份无效。");
                JSONObject response=netease("/api/song/enhance/player/url",new JSONObject().put("ids",new JSONArray().put(Long.parseLong(id))).put("br",192000),req);
                JSONObject item=response.getJSONArray("data").getJSONObject(0);
                if(item.optInt("code")!=200||!item.isNull("freeTrialInfo")||item.isNull("url"))throw new IOException("这首歌暂不提供完整播放。");
                address=item.getString("url").replaceFirst("^http:","https:");expires=System.currentTimeMillis()+Math.max(1,item.optInt("expi",300))*1000L;break;
            }
            case "tencent": {
                JSONObject item=json("https://c.y.qq.com/v8/fcg-bin/fcg_play_single_song.fcg?songmid="+id+"&platform=yqq&format=json",provider,null,req).getJSONArray("data").getJSONObject(0);
                JSONObject param=new JSONObject().put("guid","1234567890").put("songmid",new JSONArray().put(id)).put("filename",new JSONArray().put("M500"+item.getJSONObject("file").getString("media_mid")+".mp3")).put("songtype",new JSONArray().put(item.optInt("type"))).put("uin","0").put("loginflag",0).put("platform","20");
                JSONObject body=new JSONObject().put("req_0",new JSONObject().put("module","vkey.GetVkeyServer").put("method","CgiGetVkey").put("param",param));
                JSONObject d=json("https://u.y.qq.com/cgi-bin/musicu.fcg?format=json&data="+URLEncoder.encode(body.toString(),"UTF-8"),provider,null,req).getJSONObject("req_0").getJSONObject("data");
                JSONObject itemUrl=d.getJSONArray("midurlinfo").getJSONObject(0);String p=itemUrl.optString("purl");if(itemUrl.optString("vkey").isEmpty()||p.isEmpty()||p.contains("RS01"))throw new IOException("这首歌暂不提供完整播放。");address=(d.getJSONArray("sip").getString(0)+p).replaceFirst("^http:","https:");break;
            }
            case "kuwo": {
                JSONObject d=json("https://www.kuwo.cn/api/v1/www/music/playUrl?mid="+id+"&type=music&httpsStatus=1",provider,null,req);if(d.optInt("code")!=200)throw new IOException("这首歌暂不提供完整播放。");address=d.getJSONObject("data").getString("url").replaceFirst("^http:","https:");break;
            }
            case "audius": {
                JSONObject d=json("https://api.audius.co/v1/tracks/"+id+"?app_name=SanyuAndroid",provider,null,req).getJSONObject("data");if(!d.optBoolean("is_streamable")||d.optBoolean("is_stream_gated"))throw new IOException("这首歌的音源暂时不可用。");address="https://api.audius.co/v1/tracks/"+id+"/stream?app_name=SanyuAndroid";break;
            }
            default:throw new IOException("暂未配置此音源。");
        }
        // Follow and validate each redirect before handing a final media address to MediaPlayer.
        for(int redirect=0;redirect<6;redirect++){
            HttpsURLConnection c=open(address,provider,req);c.setRequestProperty("Range","bytes=0-0");
            try{int status=c.getResponseCode();if(status>=300&&status<400){String location=c.getHeaderField("Location");if(location==null)throw new IOException("音源地址不可用。");address=new URL(new URL(address),location).toString();continue;}
                String mime=c.getContentType();if((status!=200&&status!=206)||mime==null||!(mime.startsWith("audio/")||mime.startsWith("application/octet-stream")))throw new IOException("音源没有返回可播放音频。");req.check();return new Resolved(address,provider,track.optString("recordingId",provider+":"+id),expires);
            }finally{c.disconnect();}
        }throw new IOException("音源跳转次数过多。");
    }
    private static String hex(byte[] bytes){StringBuilder out=new StringBuilder();for(byte b:bytes)out.append(String.format(Locale.ROOT,"%02x",b&255));return out.toString();}
    private static String read(InputStream input,int max,Request request) throws Exception {ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] block=new byte[8192];int n;while((n=input.read(block))!=-1){if(request!=null)request.check();if(out.size()+n>max)throw new IOException("音源响应过大。");out.write(block,0,n);}return out.toString("UTF-8");}
}
