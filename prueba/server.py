# Sirve el juego y apunta lo que cuenta la página (errores, fotogramas, gráfica).
import http.server, sys
PROBE = b"""<script>(function(){
var n=0;function send(m){navigator.sendBeacon('/log',(performance.now()|0)+' '+m)}
send('INICIO '+location.search+' '+navigator.userAgent);
addEventListener('error',function(e){send('ERROR '+(e.message||'recurso')+' '+(e.filename||(e.target&&e.target.src)||'')+':'+(e.lineno||0))},true);
addEventListener('unhandledrejection',function(e){send('RECHAZO '+(e.reason&&e.reason.stack||e.reason))});
['error','warn'].forEach(function(k){var o=console[k];console[k]=function(){send(k+' '+[].slice.call(arguments).map(String).join(' ').slice(0,1500));o.apply(console,arguments)}});
var g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,o){var x=g.call(this,t,o);if(x&&location.search==='?cortado'&&/webgl/.test(t))x.getExtension('WEBGL_lose_context').loseContext();if(t==='webgl2'){var c=this;
if(!c._w){c._w=1;c.addEventListener('webglcontextlost',function(){send('CONTEXTO PERDIDO frames='+window.gameFrames)});
var d=x&&x.getExtension('WEBGL_debug_renderer_info');send('webgl2 '+!!x+' perdido='+(x&&x.isContextLost())+' '+(x&&x.getParameter(d?d.UNMASKED_RENDERER_WEBGL:x.RENDERER)))}}return x};
setInterval(function(){var c=document.getElementById('game'),e=document.getElementById('error');n++;if(n<16)send('frames='+window.gameFrames+' '+document.getElementById('stats').textContent.replace('\\n',' ')+' lienzo='+c.width+'x'+c.height+' cargando='+(document.getElementById('loading').hidden?'no':document.getElementById('loading').textContent)+' error='+e.textContent)},2000);
})()</script>"""
class H(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get('Content-Length', 0))).decode('utf8', 'replace')
        open('/tmp/log.txt', 'a').write(body + '\n'); self.send_response(204); self.end_headers()
    def do_GET(self):
        if self.path.split('?')[0] == '/':
            html = open('index.html', 'rb').read().replace(b'<head>', b'<head>' + PROBE, 1)
            self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(html))); self.end_headers(); self.wfile.write(html)
        else: super().do_GET()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('', 8000), H).serve_forever()
