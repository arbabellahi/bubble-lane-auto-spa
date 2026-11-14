/* Bubble Lane Auto Spa — original decorative WebGL artwork. No network dependencies. */
(function () {
  'use strict';
  var mounted = new WeakMap();
  var TAU = Math.PI * 2;
  var clamp = function (n, lo, hi) { return Math.max(lo, Math.min(hi, n)); };
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return a.map(function (v) { return v / l; }); }
  function cross(a,b) { return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]; }
  function sub(a,b) { return a.map(function(v,i){return v-b[i];}); }
  function identity() { return [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]; }
  function multiply(a,b) {
    var r = new Array(16).fill(0);
    for(var c=0;c<4;c++) for(var row=0;row<4;row++) for(var k=0;k<4;k++) r[c*4+row]+=a[k*4+row]*b[c*4+k];
    return r;
  }
  function model(p,s,r) {
    var ax=r[0],ay=r[1],az=r[2],cx=Math.cos(ax),sx=Math.sin(ax),cy=Math.cos(ay),sy=Math.sin(ay),cz=Math.cos(az),sz=Math.sin(az);
    var rx=[1,0,0,0,0,cx,sx,0,0,-sx,cx,0,0,0,0,1],ry=[cy,0,-sy,0,0,1,0,0,sy,0,cy,0,0,0,0,1],rz=[cz,sz,0,0,-sz,cz,0,0,0,0,1,0,0,0,0,1];
    var m=multiply(ry,multiply(rx,rz));
    for(var i=0;i<3;i++) { m[i]*=s[0];m[4+i]*=s[1];m[8+i]*=s[2]; }
    m[12]=p[0];m[13]=p[1];m[14]=p[2];return m;
  }
  function view(eye, center) {
    var z=norm(sub(eye,center)),x=norm(cross([0,1,0],z)),y=cross(z,x);
    return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-x.reduce(function(s,v,i){return s+v*eye[i];},0),-y.reduce(function(s,v,i){return s+v*eye[i];},0),-z.reduce(function(s,v,i){return s+v*eye[i];},0),1];
  }
  function perspective(fovy,aspect,near,far) {var f=1/Math.tan(fovy/2),nf=1/(near-far);return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0];}
  function normalMatrix(m) {
    var a=[m[0],m[1],m[2]],b=[m[4],m[5],m[6]],c=[m[8],m[9],m[10]],bc=cross(b,c),ca=cross(c,a),ab=cross(a,b),d=a[0]*bc[0]+a[1]*bc[1]+a[2]*bc[2];
    return bc.concat(ca,ab).map(function(n){return n/(d||1);});
  }
  function mesh() { return {p:[],n:[]}; }
  function tri(m,a,b,c,na,nb,nc) { var n=na||norm(cross(sub(b,a),sub(c,a)));m.p.push.apply(m.p,a.concat(b,c));m.n.push.apply(m.n,n.concat(nb||n,nc||n)); }
  function quad(m,a,b,c,d) {tri(m,a,b,c);tri(m,a,c,d);}
  function box() {
    var m=mesh(),a=-.5,b=.5;
    quad(m,[b,a,a],[b,b,a],[b,b,b],[b,a,b]);quad(m,[a,a,b],[a,b,b],[a,b,a],[a,a,a]);
    quad(m,[a,b,a],[a,b,b],[b,b,b],[b,b,a]);quad(m,[a,a,b],[a,a,a],[b,a,a],[b,a,b]);
    quad(m,[a,a,b],[b,a,b],[b,b,b],[a,b,b]);quad(m,[b,a,a],[a,a,a],[a,b,a],[b,b,a]);return m;
  }
  function sphere(rows,cols) {
    var m=mesh();rows=rows||14;cols=cols||24;
    function point(i,j){var v=i/rows*Math.PI,u=j/cols*TAU;return [Math.sin(v)*Math.cos(u),Math.cos(v),Math.sin(v)*Math.sin(u)];}
    for(var i=0;i<rows;i++) for(var j=0;j<cols;j++){var a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);tri(m,a,b,c,a,b,c);tri(m,a,c,d,a,c,d);}return m;
  }
  function cylinder(n) {
    var m=mesh();n=n||64;
    for(var i=0;i<n;i++) {var a=i/n*TAU,b=(i+1)/n*TAU,pa=[Math.cos(a),-.5,Math.sin(a)],pb=[Math.cos(b),-.5,Math.sin(b)],pc=[pb[0],.5,pb[2]],pd=[pa[0],.5,pa[2]],na=[pa[0],0,pa[2]],nb=[pb[0],0,pb[2]];tri(m,pa,pb,pc,na,nb,nb);tri(m,pa,pc,pd,na,nb,na);tri(m,[0,.5,0],pd,pc,[0,1,0]);tri(m,[0,-.5,0],pb,pa,[0,-1,0]);}return m;
  }
  function torus(major,minor,arc,segments,sides) {
    var m=mesh(),n=segments||72,k=sides||10,angle=arc||TAU;
    function point(i,j){var a=i/n*angle,b=j/k*TAU,rad=major+minor*Math.cos(b);return [[rad*Math.cos(a),minor*Math.sin(b),rad*Math.sin(a)],[Math.cos(b)*Math.cos(a),Math.sin(b),Math.cos(b)*Math.sin(a)]];}
    for(var i=0;i<n;i++)for(var j=0;j<k;j++){var a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);tri(m,a[0],b[0],c[0],a[1],b[1],c[1]);tri(m,a[0],c[0],d[0],a[1],c[1],d[1]);}return m;
  }
  function loft(sections) {
    var m=mesh(),rings=sections.map(function(s){var x=s[0],w=s[1],lo=s[2],hi=s[3];return [[x,lo,w*.82],[x,lo+.10,w],[x,hi-.12,w],[x,hi,w*.83],[x,hi,-w*.83],[x,hi-.12,-w],[x,lo+.10,-w],[x,lo,-w*.82]];});
    for(var i=0;i<rings.length-1;i++)for(var j=0;j<8;j++)quad(m,rings[i][j],rings[i+1][j],rings[i+1][(j+1)%8],rings[i][(j+1)%8]);
    for(var k=1;k<7;k++){tri(m,rings[0][0],rings[0][k+1],rings[0][k]);var last=rings[rings.length-1];tri(m,last[0],last[k],last[k+1]);}return m;
  }
  function panel(a,b,c,d) {var m=mesh();quad(m,a,b,c,d);return m;}
  var VERT='attribute vec3 aPosition;attribute vec3 aNormal;uniform mat4 uModel;uniform mat4 uVP;uniform mat3 uNormal;varying vec3 vPosition;varying vec3 vNormal;void main(){vec4 p=uModel*vec4(aPosition,1.0);vPosition=p.xyz;vNormal=normalize(uNormal*aNormal);gl_Position=uVP*p;}';
  var FRAG='precision mediump float;uniform vec3 uColor;uniform vec3 uEye;uniform float uMetal;uniform float uGlow;uniform float uAlpha;uniform float uBubble;varying vec3 vPosition;varying vec3 vNormal;void main(){vec3 N=normalize(vNormal);vec3 V=normalize(uEye-vPosition);vec3 L=normalize(vec3(3.0,7.0,5.0));vec3 B=normalize(vec3(-5.0,3.0,-4.0));float diffuse=max(dot(N,L),0.0);float blue=max(dot(N,B),0.0);float spec=pow(max(dot(N,normalize(V+L)),0.0),48.0);float rim=pow(1.0-max(dot(N,V),0.0),3.0);vec3 color=uColor*(.34+diffuse*.68)+vec3(.02,.19,.31)*blue+vec3(.84,.93,1.0)*spec*(.25+uMetal*.9)+vec3(.04,.40,.60)*rim*uMetal;float environment=smoothstep(-.12,.35,reflect(-V,N).y);color+=vec3(.28,.40,.48)*environment*uMetal*.25;color=mix(color,uColor,uGlow);float alpha=uAlpha;if(uBubble>.5){color=mix(vec3(.05,.18,.28),vec3(.31,.83,1.0),rim)+vec3(.8,.95,1.0)*spec*.9;alpha=(.045+rim*.68)*uAlpha;}gl_FragColor=vec4(color,alpha);}';

  // A genuine perspective-projected software renderer for browsers without a GPU.
  // The scene remains interactive and uses the same model geometry and lighting math.
  function mountSoftware(canvas) {
    var ctx=canvas.getContext('2d',{alpha:true});
    if(!ctx){canvas.dataset.heroStatus='artwork-fallback';return null;}
    var parts=[],lines=[],dots=[],sceneColors={body:[155,195,214],silver:[194,220,230],glass:[13,43,64],dark:[8,19,29],rubber:[12,17,23],rim:[120,159,183],blue:[18,168,255],cyan:[99,225,255],lime:[190,255,80],platform:[16,39,57]};
    var b=box(),cy=cylinder(20),sp=sphere(7,12),arch=torus(1.55,.078,Math.PI,32,6);
    function add(g,p,s,c,r,metal,glow,car){parts.push({g:g,m:model(p||[0,0,0],s||[1,1,1],r||[0,0,0]),c:typeof c==='string'?sceneColors[c]:c,metal:metal||0,glow:glow||0,car:!!car});}
    function transform(m,p){return [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];}
    function circleLine(radius,y,color,width){for(var i=0;i<64;i++){var a=i/64*TAU,d=(i+1)/64*TAU;lines.push({a:[Math.cos(a)*radius,y,Math.sin(a)*radius],b:[Math.cos(d)*radius,y,Math.sin(d)*radius],color:color,width:width});}}
    add(cy,[0,-.07,0],[3,.22,3],'platform',null,.4);
    circleLine(2.9,.052,'#12a8ff',2.1);circleLine(2.59,.056,'#205974',.7);
    // Cast-shadow disks sit on the turntable, underneath the car.
    add(cylinder(32),[.03,.052,0],[2.08,.004,1.16],[10,25,36],null,0,1);
    add(cylinder(32),[.03,.055,0],[1.83,.004,.90],[7,19,28],null,0,1);
    add(loft([[-1.95,.62,.40,.68],[-1.66,.84,.35,.89],[-.8,.86,.36,.97],[.72,.83,.36,.91],[1.60,.77,.40,.78],[1.94,.59,.47,.64]]),null,null,'body',null,.85,0,true);
    add(b,[0,.40,0],[3.45,.12,1.50],'dark',null,.15,0,true);
    add(loft([[-1.36,.73,.87,.96],[-.70,.63,.91,1.51],[.28,.61,.91,1.52],[.94,.70,.86,.96]]),null,null,'glass',null,.92,0,true);
    add(loft([[-.77,.63,1.45,1.51],[-.58,.63,1.49,1.55],[.19,.61,1.49,1.54],[.34,.60,1.44,1.49]]),null,null,'silver',null,.90,0,true);
    add(panel([.40,.956,-.60],[1.58,.80,-.56],[1.58,.80,.56],[.40,.956,.60]),null,null,'silver',null,.8,0,true);
    add(panel([-1.90,.70,.52],[-1.33,.966,.67],[-1.33,.966,-.67],[-1.90,.70,-.52]),null,null,'body',null,.8,0,true);
    [-1,1].forEach(function(side){
      add(b,[-.25,1.20,side*.70],[.075,.48,.035],'silver',[.19*side,0,0],.7,0,true);
      add(b,[0,.81,side*.847],[2.30,.023,.025],'silver',null,.7,0,true);
      add(b,[-.05,.60,side*.858],[.014,.30,.012],'dark',null,0,0,true);
      add(b,[.45,.76,side*.857],[.20,.026,.022],'silver',null,.7,0,true);
      add(b,[-.78,.76,side*.857],[.20,.026,.022],'silver',null,.7,0,true);
      add(sp,[.61,1.02,side*.83],[.16,.073,.11],'silver',null,.9,0,true);
      add(b,[0,.435,side*.79],[2.45,.022,.025],'cyan',null,0,.9,true);
      [-1.22,1.23].forEach(function(x){
        add(cy,[x,.40,side*.79],[.39,.23,.39],'rubber',[Math.PI/2,0,0],.10,0,true);
        add(cy,[x,.40,side*.915],[.285,.018,.285],'rim',[Math.PI/2,0,0],.85,0,true);
        add(cylinder(16),[x,.40,side*.927],[.235,.02,.235],'dark',[Math.PI/2,0,0],.3,0,true);
        for(var j=0;j<5;j++){var a=j/5*TAU;add(b,[x+Math.cos(a)*.11,.40+Math.sin(a)*.11,side*.95],[.215,.032,.016],'silver',[0,0,a],.85,0,true);}
        add(cylinder(10),[x,.40,side*.963],[.062,.02,.062],'cyan',[Math.PI/2,0,0],.7,.5,true);
      });
      add(b,[1.88,.667,side*.43],[.06,.065,.30],[173,240,255],[0,side*.18,0],0,.95,true);
      add(b,[-1.88,.71,side*.47],[.05,.055,.27],[255,64,83],null,0,.85,true);
    });
    add(b,[1.927,.57,0],[.025,.10,.72],'dark',null,.3,0,true);
    add(arch,[-1.15,1.08,0],[1,1,1],'blue',[-Math.PI/2,-Math.PI/2,0],.15,.65);
    [-1,1].forEach(function(side){add(cy,[-1.15,.55,side*1.55],[.078,1.10,.078],'blue',null,.2,.6);add(cy,[-1.15,.10,side*1.55],[.19,.17,.19],'dark',null,.4);add(b,[-1.16,.57,side*1.55],[.095,.44,.085],'lime',null,0,.8);});
    [[-2.15,2.14,.73,.27],[1.62,2.15,-.8,.32],[2.37,1.35,.52,.17],[-.35,3.06,-.06,.22],[-2.60,.95,-.59,.18],[.85,2.94,.87,.12],[2.22,.66,-1.24,.12],[-1.05,2.50,1.86,.11]].forEach(function(p,i){dots.push({p:p.slice(0,3),r:p[3],phase:i*1.71});});
    // Bake model transforms once. Only the subtle car yaw is transformed per frame.
    var faces=[];
    parts.forEach(function(part){var nm=normalMatrix(part.m);for(var i=0;i<part.g.p.length;i+=9){var a=transform(part.m,part.g.p.slice(i,i+3)),c=transform(part.m,part.g.p.slice(i+3,i+6)),d=transform(part.m,part.g.p.slice(i+6,i+9)),nx=(part.g.n[i]+part.g.n[i+3]+part.g.n[i+6])/3,ny=(part.g.n[i+1]+part.g.n[i+4]+part.g.n[i+7])/3,nz=(part.g.n[i+2]+part.g.n[i+5]+part.g.n[i+8])/3;var n=norm([nm[0]*nx+nm[3]*ny+nm[6]*nz,nm[1]*nx+nm[4]*ny+nm[7]*nz,nm[2]*nx+nm[5]*ny+nm[8]*nz]);faces.push({v:[a,c,d],n:n,c:part.c,metal:part.metal,glow:part.glow,car:part.car});}});
    var reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),visible=true,dead=false,raf=0,lastFrame=0,lastTime=0,elapsed=0,px=0,py=0,targetX=0,targetY=0,dragYaw=0,dragStart=0,dragOrigin=0,dragging=false;
    var oldTouch=canvas.style.touchAction;canvas.style.touchAction='pan-y';
    var light=norm([3,7,5]),back=norm([-5,3,-4]),rasterKey='',rasterImage=null,zBuffer=null;
    function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
    function rotate(p,cos,sin){return [p[0]*cos+p[2]*sin,p[1],-p[0]*sin+p[2]*cos];}
    function render(now){raf=0;if(dead||!visible||document.hidden)return;
      // Software animation is capped at 24 FPS; hidden and reduced-motion scenes stop.
      if(!reduced.matches&&now-lastFrame<41){raf=requestAnimationFrame(render);return;}lastFrame=now;
      var dt=lastTime?Math.min((now-lastTime)/1000,.08):0;lastTime=now;if(!reduced.matches)elapsed+=dt;
      var rect=canvas.getBoundingClientRect(),resolutionCap=rect.width<500?420:600,dpr=Math.min(window.devicePixelRatio||1,resolutionCap/Math.max(rect.width,rect.height)),w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      ctx.clearRect(0,0,w,h);px+=(targetX-px)*.12;py+=(targetY-py)*.12;
      var t=reduced.matches?0:elapsed,yaw=.82+px*.12+dragYaw,dist=w/h<.85?10.5:9.1,eye=[Math.sin(yaw)*dist,4.05+py*.4,Math.cos(yaw)*dist],forward=norm(sub([0,1.15,0],eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),f=h/(2*Math.tan(18*Math.PI/180));
      function project(p){var q=sub(p,eye),z=dot(q,forward);return [w*.5+dot(q,right)*f/z,h*.5-dot(q,up)*f/z,z];}
      var ca=1,sa=0,items=[];
      faces.forEach(function(face){var v=face.car?face.v.map(function(p){return rotate(p,ca,sa);}):face.v,n=face.car?rotate(face.n,ca,sa):face.n,center=[(v[0][0]+v[1][0]+v[2][0])/3,(v[0][1]+v[1][1]+v[2][1])/3,(v[0][2]+v[1][2]+v[2][2])/3],toEye=norm(sub(eye,center));
        if(dot(n,toEye)<-.035)return;
        var p=v.map(project),depth=(p[0][2]+p[1][2]+p[2][2])/3;if(depth<.1)return;
        var diffuse=Math.max(0,dot(n,light)),blue=Math.max(0,dot(n,back)),half=norm([toEye[0]+light[0],toEye[1]+light[1],toEye[2]+light[2]]),spec=Math.pow(Math.max(0,dot(n,half)),32)*face.metal,rim=Math.pow(1-Math.max(0,dot(n,toEye)),3)*face.metal;
        var color=face.c.map(function(c,i){var value=c*(.42+.60*diffuse)+[3,21,36][i]*blue+[120,145,160][i]*spec+[5,31,49][i]*rim;return Math.round(clamp(value*(1-face.glow)+c*face.glow,0,255));});
        items.push({type:'face',p:p,depth:depth,color:'rgb('+color.join(',')+')',rgb:color});
      });
      lines.forEach(function(line){var a=project(line.a),b=project(line.b);items.push({type:'line',a:a,b:b,color:line.color,width:line.width*dpr,depth:(a[2]+b[2])/2-.012});});
      dots.forEach(function(bubble){var p=bubble.p.slice();p[1]+=.12*Math.sin(t*.7+bubble.phase);p[0]+=.045*Math.cos(t*.4+bubble.phase);var q=project(p);items.push({type:'bubble',p:q,r:bubble.r*f/q[2],depth:q[2]});});
      // Per-pixel reciprocal depth eliminates triangle-order artifacts between body,
      // roof, wheels, and the platform. Cache the solid scene while its camera is still.
      var nextRasterKey=w+'x'+h+':'+yaw.toFixed(4)+':'+eye[1].toFixed(4);
      if(nextRasterKey!==rasterKey||!rasterImage){
        rasterKey=nextRasterKey;rasterImage=ctx.createImageData(w,h);zBuffer=new Float32Array(w*h);
        var pixels=rasterImage.data;
        items.forEach(function(item){if(item.type!=='face')return;
          var a=item.p[0],b=item.p[1],c=item.p[2],den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<.00001)return;
          var minX=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),maxX=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0]))),minY=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),maxY=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
          var dx0=(b[1]-c[1])/den,dy0=(c[0]-b[0])/den,dx1=(c[1]-a[1])/den,dy1=(a[0]-c[0])/den;
          var start0=dx0*(minX+.5-c[0])+dy0*(minY+.5-c[1]),start1=dx1*(minX+.5-c[0])+dy1*(minY+.5-c[1]),iza=1/a[2],izb=1/b[2],izc=1/c[2],red=item.rgb[0],green=item.rgb[1],blue=item.rgb[2];
          for(var y=minY;y<=maxY;y++){var wa=start0,wb=start1,index=y*w+minX;for(var x=minX;x<=maxX;x++,index++,wa+=dx0,wb+=dx1){var wc=1-wa-wb;if(wa<-.000001||wb<-.000001||wc<-.000001)continue;var invZ=wa*iza+wb*izb+wc*izc;if(invZ<=zBuffer[index])continue;zBuffer[index]=invZ;var pi=index*4;pixels[pi]=red;pixels[pi+1]=green;pixels[pi+2]=blue;pixels[pi+3]=255;}start0+=dy0;start1+=dy1;}
        });
      }
      ctx.putImageData(rasterImage,0,0);
      items.sort(function(a,b){return b.depth-a.depth;});
      items.forEach(function(item){
        if(item.type==='face')return;
        if(item.type==='line'){var lx=item.b[0]-item.a[0],ly=item.b[1]-item.a[1],steps=Math.max(1,Math.ceil(Math.max(Math.abs(lx),Math.abs(ly)))),pen=false;ctx.beginPath();for(var li=0;li<=steps;li++){var lt=li/steps,sx=item.a[0]+lx*lt,sy=item.a[1]+ly*lt,ix=Math.round(sx),iy=Math.round(sy),lineInvZ=(1-lt)/item.a[2]+lt/item.b[2],clear=ix>=0&&iy>=0&&ix<w&&iy<h&&lineInvZ+.00008>=zBuffer[iy*w+ix];if(clear){if(pen)ctx.lineTo(sx,sy);else ctx.moveTo(sx,sy);pen=true;}else pen=false;}ctx.strokeStyle=item.color;ctx.lineWidth=item.width;ctx.stroke();}
        else{var x=item.p[0],y=item.p[1],r=item.r;var g=ctx.createRadialGradient(x-r*.33,y-r*.38,r*.07,x,y,r);g.addColorStop(0,'rgba(228,252,255,.70)');g.addColorStop(.12,'rgba(99,225,255,.14)');g.addColorStop(.67,'rgba(18,168,255,.025)');g.addColorStop(.94,'rgba(85,203,255,.35)');g.addColorStop(1,'rgba(138,226,255,.65)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.beginPath();ctx.arc(x-r*.06,y-r*.06,r*.73,Math.PI*1.15,Math.PI*1.61);ctx.strokeStyle='rgba(229,252,255,.67)';ctx.lineWidth=Math.max(1,r*.035);ctx.stroke();}
      });
      if(!reduced.matches)raf=requestAnimationFrame(render);
    }
    function request(){if(!raf&&!dead&&visible&&!document.hidden){lastTime=0;lastFrame=0;raf=requestAnimationFrame(render);}}
    function stop(){if(raf)cancelAnimationFrame(raf);raf=0;lastTime=0;}
    function move(e){var r=canvas.getBoundingClientRect();targetX=clamp((e.clientX-r.left)/r.width*2-1,-1,1);targetY=clamp((e.clientY-r.top)/r.height*2-1,-1,1);if(dragging)dragYaw=clamp(dragOrigin+(e.clientX-dragStart)*.004,-.75,.75);if(reduced.matches){px=targetX;py=targetY;}request();}
    function down(e){if(e.pointerType==='touch')return;dragging=true;dragStart=e.clientX;dragOrigin=dragYaw;canvas.setPointerCapture(e.pointerId);}
    function up(){dragging=false;}
    function leave(){if(!dragging){targetX=targetY=0;request();}}
    function visibility(){document.hidden?stop():request();}
    function motionChange(){stop();request();}
    canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('pointerleave',leave);document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',motionChange);
    var io=window.IntersectionObserver?new IntersectionObserver(function(entries){visible=entries[0].isIntersecting;visible?request():stop();},{rootMargin:'100px'}):null;if(io)io.observe(canvas);
    var ro=window.ResizeObserver?new ResizeObserver(request):null;if(ro)ro.observe(canvas);else window.addEventListener('resize',request);
    var api={destroy:function(){dead=true;stop();if(io)io.disconnect();if(ro)ro.disconnect();window.removeEventListener('resize',request);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);canvas.removeEventListener('pointerleave',leave);document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',motionChange);canvas.style.touchAction=oldTouch;canvas.parentElement.classList.remove('hero-3d-ready');mounted.delete(canvas);},render:request};
    mounted.set(canvas,api);canvas.dataset.heroStatus='software-3d-ready';canvas.parentElement.classList.add('hero-3d-ready');canvas.dispatchEvent(new CustomEvent('bubblelane:hero-ready',{bubbles:true}));request();return api;
  }

  function mount(canvas) {
    if(!canvas || mounted.has(canvas)) return mounted.get(canvas)||null;
    canvas.dataset.heroStatus='initializing';
    var gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:'low-power'});
    if(!gl)return mountSoftware(canvas);
    var vs,fs,program,resources=[];
    function shader(type,code){var s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;}
    try{vs=shader(gl.VERTEX_SHADER,VERT);fs=shader(gl.FRAGMENT_SHADER,FRAG);program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('WebGL program link failed');}catch(e){var replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);return mountSoftware(replacement);}
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
    var attrs={p:gl.getAttribLocation(program,'aPosition'),n:gl.getAttribLocation(program,'aNormal')},uniforms={};
    ['Model','VP','Normal','Color','Eye','Metal','Glow','Alpha','Bubble'].forEach(function(n){uniforms[n]=gl.getUniformLocation(program,'u'+n);});
    function upload(data){var p=gl.createBuffer(),n=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,p);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data.p),gl.STATIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,n);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data.n),gl.STATIC_DRAW);resources.push(p,n);return {p:p,n:n,count:data.p.length/3};}
    var geometries={box:upload(box()),sphere:upload(sphere()),cylinder:upload(cylinder()),ring:upload(torus(2.88,.025)),innerRing:upload(torus(2.57,.012)),arch:upload(torus(1.55,.075,Math.PI)),wheelRing:upload(torus(.28,.018))};
    var objects=[],bubbles=[];
    var colors={blue:[.025,.57,1],cyan:[.04,.83,1],lime:[.65,.99,.16],silver:[.69,.83,.89],body:[.56,.77,.86],dark:[.023,.05,.075],glass:[.025,.11,.17],rubber:[.018,.025,.032],rim:[.51,.67,.75],platform:[.035,.08,.115]};
    function add(g,p,s,c,rot,metal,glow,group,alpha){var o={g:typeof g==='string'?geometries[g]:upload(g),p:p||[0,0,0],s:s||[1,1,1],c:typeof c==='string'?colors[c]:c,r:rot||[0,0,0],metal:metal||0,glow:glow||0,group:group||'',alpha:alpha===undefined?1:alpha};objects.push(o);return o;}
    add('cylinder',[0,-.08,0],[3.0,.22,3.0],'platform',null,.6);
    add('ring',[0,.055,0],[1,1,1],'blue',null,0,1);
    add('innerRing',[0,.058,0],[1,1,1],[.08,.25,.34],null,0,.6);
    for(var tick=0;tick<16;tick++){var ta=tick/16*TAU;add('box',[Math.cos(ta)*2.72,.064,Math.sin(ta)*2.72],[.11,.008,.025],tick%4===0?'cyan':[.10,.25,.32],[0,-ta,0],0,.9);}
    // A compact, original car sculpture; never presented as a customer's vehicle.
    add(loft([[-1.95,.62,.40,.68],[-1.66,.84,.35,.89],[-.8,.86,.36,.97],[.72,.83,.36,.91],[1.60,.77,.40,.78],[1.94,.59,.47,.64]]),null,null,'body',null,.9,0,'car');
    add('box',[.0,.41,0],[3.45,.16,1.52],'dark',null,.25,0,'car');
    add(loft([[-1.36,.73,.87,.96],[-.70,.63,.91,1.51],[.28,.61,.91,1.52],[.94,.70,.86,.96]]),null,null,'glass',null,.95,0,'car');
    add(loft([[-.77,.63,1.45,1.51],[-.58,.63,1.49,1.55],[.19,.61,1.49,1.54],[.34,.60,1.44,1.49]]),null,null,'silver',null,.95,0,'car');
    // Hood and hatch catch the studio light.
    add(panel([.40,.956,-.60],[1.58,.80,-.56],[1.58,.80,.56],[.40,.956,.60]),null,null,'silver',null,.85,0,'car');
    add(panel([-1.90,.70,.52],[-1.33,.966,.67],[-1.33,.966,-.67],[-1.90,.70,-.52]),null,null,'body',null,.85,0,'car');
    // Window pillars, doors, side light, mirrors.
    [-1,1].forEach(function(side){
      add('box',[-.25,1.20,side*.70],[.075,.48,.035],'silver',[.19*side,0,0],.7,0,'car');
      add('box',[.0,.81,side*.847],[2.3,.024,.025],'silver',null,.8,0,'car');
      add('box',[-.05,.60,side*.858],[.015,.30,.012],'dark',null,0,0,'car');
      add('box',[.45,.76,side*.857],[.20,.025,.022],'rim',null,.7,0,'car');
      add('box',[-.78,.76,side*.857],[.20,.025,.022],'rim',null,.7,0,'car');
      add('sphere',[.61,1.02,side*.83],[.17,.075,.11],'silver',null,.85,0,'car');
      add('box',[.0,.43,side*.79],[2.45,.025,.025],'cyan',null,0,.85,'car');
      [-1.22,1.23].forEach(function(x){
        add('cylinder',[x,.40,side*.79],[.39,.23,.39],'rubber',[Math.PI/2,0,0],.12,0,'car');
        add('cylinder',[x,.40,side*.915],[.285,.018,.285],'rim',[Math.PI/2,0,0],.85,0,'car');
        add('cylinder',[x,.40,side*.927],[.235,.020,.235],'dark',[Math.PI/2,0,0],.25,0,'car');
        add('wheelRing',[x,.40,side*.944],[1,1,1],'silver',[Math.PI/2,0,0],.8,0,'car');
        for(var sp=0;sp<5;sp++){var a=sp/5*TAU;add('box',[x+Math.cos(a)*.11,.40+Math.sin(a)*.11,side*.948],[.215,.034,.018],'silver',[0,0,a],.85,0,'car');}
        add('cylinder',[x,.40,side*.963],[.065,.020,.065],'cyan',[Math.PI/2,0,0],.7,.3,'car');
      });
    });
    add('box',[1.927,.57,0],[.025,.11,.72],'dark',null,.3,0,'car');
    [-1,1].forEach(function(side){
      add('box',[1.88,.667,side*.43],[.06,.065,.30],[.64,.96,1],[0,side*.18,0],0,.95,'car');
      add('box',[-1.88,.71,side*.47],[.05,.055,.27],[1,.18,.22],null,0,.85,'car');
    });
    // Wash arch behind the car: luminous blue, with a small lime accent.
    add('arch',[-1.15,1.08,0],[1,1,1],'blue',[-Math.PI/2,-Math.PI/2,0],0,.72);
    [-1,1].forEach(function(side){
      add('cylinder',[-1.15,.55,side*1.55],[.075,1.10,.075],'blue',null,.25,.65);
      add('cylinder',[-1.15,.10,side*1.55],[.19,.17,.19],'dark',null,.6);
      add('box',[-1.16,.57,side*1.55],[.09,.48,.08],'lime',null,0,.8);
    });
    var bubbleSpec=[[-2.15,2.14,.73,.27],[1.62,2.15,-.80,.32],[2.37,1.35,.52,.17],[-.35,3.06,-.06,.22],[-2.60,.95,-.59,.18],[.85,2.94,.87,.12],[2.22,.66,-1.24,.12],[-1.05,2.50,1.86,.11]];
    bubbleSpec.forEach(function(p,i){bubbles.push({g:geometries.sphere,p:p.slice(0,3),radius:p[3],phase:i*1.71});});
    var reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),visible=true,dead=false,raf=0,last=0,elapsed=0,targetX=0,targetY=0,px=0,py=0,dragging=false,startX=0,startY=0,dragYaw=0,lastYaw=0;
    var canvasStyle=canvas.style.touchAction;canvas.style.touchAction='pan-y';
    function resize(){var r=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.6),w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}gl.viewport(0,0,w,h);}
    function drawObject(o,group){var matrix=model(o.p,o.s,o.r);if(group)matrix=multiply(group,matrix);gl.bindBuffer(gl.ARRAY_BUFFER,o.g.p);gl.enableVertexAttribArray(attrs.p);gl.vertexAttribPointer(attrs.p,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,o.g.n);gl.enableVertexAttribArray(attrs.n);gl.vertexAttribPointer(attrs.n,3,gl.FLOAT,false,0,0);gl.uniformMatrix4fv(uniforms.Model,false,matrix);gl.uniformMatrix3fv(uniforms.Normal,false,normalMatrix(matrix));gl.uniform3fv(uniforms.Color,o.c);gl.uniform1f(uniforms.Metal,o.metal||0);gl.uniform1f(uniforms.Glow,o.glow||0);gl.uniform1f(uniforms.Alpha,o.alpha===undefined?1:o.alpha);gl.uniform1f(uniforms.Bubble,o.bubble?1:0);gl.drawArrays(gl.TRIANGLES,0,o.g.count);}
    function render(time){raf=0;if(dead||!visible||document.hidden)return;resize();var dt=last?Math.min((time-last)/1000,.06):0;last=time;if(!reduced.matches)elapsed+=dt;px+=(targetX-px)*.06;py+=(targetY-py)*.06;var t=reduced.matches?0:elapsed;var aspect=canvas.width/canvas.height,yaw=.82+px*.12+dragYaw,dist=aspect<.85?10.5:9.1,eye=[Math.sin(yaw)*dist,4.05+py*.45,Math.cos(yaw)*dist];var vp=multiply(perspective(36*Math.PI/180,aspect,.1,50),view(eye,[0,1.15,0]));gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(uniforms.VP,false,vp);gl.uniform3fv(uniforms.Eye,eye);var group=model([0,.012*Math.sin(t*.7),0],[1,1,1],[0,Math.sin(t*.23)*.075,0]);objects.forEach(function(o){drawObject(o,o.group==='car'?group:null);});gl.depthMask(false);bubbles.slice().sort(function(a,b){var da=Math.hypot(a.p[0]-eye[0],a.p[1]-eye[1],a.p[2]-eye[2]),db=Math.hypot(b.p[0]-eye[0],b.p[1]-eye[1],b.p[2]-eye[2]);return db-da;}).forEach(function(b){var p=b.p.slice();p[1]+=.12*Math.sin(t*.7+b.phase);p[0]+=.045*Math.cos(t*.4+b.phase);drawObject({g:b.g,p:p,s:[b.radius,b.radius,b.radius],r:[0,0,0],c:colors.cyan,bubble:true,alpha:.85});});gl.depthMask(true);if(!reduced.matches)raf=requestAnimationFrame(render);}
    function request(){if(!raf&&!dead&&visible&&!document.hidden){last=0;raf=requestAnimationFrame(render);}}
    function stop(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;}
    function move(e){var r=canvas.getBoundingClientRect();targetX=clamp((e.clientX-r.left)/r.width*2-1,-1,1);targetY=clamp((e.clientY-r.top)/r.height*2-1,-1,1);if(dragging){dragYaw=clamp(lastYaw+(e.clientX-startX)*.004,-.75,.75);}if(reduced.matches){px=targetX;py=targetY;}request();}
    function down(e){if(e.pointerType==='touch')return;dragging=true;startX=e.clientX;startY=e.clientY;lastYaw=dragYaw;canvas.setPointerCapture(e.pointerId);}
    function up(){dragging=false;}
    function leave(){if(!dragging){targetX=0;targetY=0;request();}}
    function visibility(){document.hidden?stop():request();}
    function motionChange(){stop();request();}
    function contextLost(e){e.preventDefault();stop();canvas.parentElement.classList.remove('hero-3d-ready');}
    canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('pointerleave',leave);canvas.addEventListener('webglcontextlost',contextLost);document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',motionChange);
    var observer=window.IntersectionObserver?new IntersectionObserver(function(entries){visible=entries[0].isIntersecting;visible?request():stop();},{rootMargin:'100px'}):null;if(observer)observer.observe(canvas);
    var ro=window.ResizeObserver?new ResizeObserver(request):null;if(ro)ro.observe(canvas);else window.addEventListener('resize',request);
    var api={destroy:function(){dead=true;stop();if(observer)observer.disconnect();if(ro)ro.disconnect();window.removeEventListener('resize',request);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);canvas.removeEventListener('pointerleave',leave);canvas.removeEventListener('webglcontextlost',contextLost);document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',motionChange);resources.forEach(function(b){gl.deleteBuffer(b);});gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);canvas.style.touchAction=canvasStyle;canvas.parentElement.classList.remove('hero-3d-ready');mounted.delete(canvas);},render:request};
    mounted.set(canvas,api);canvas.dataset.heroStatus='webgl-ready';canvas.parentElement.classList.add('hero-3d-ready');canvas.dispatchEvent(new CustomEvent('bubblelane:hero-ready',{bubbles:true}));request();return api;
  }
  window.BubbleLaneHero={mount:mount};
  function boot(){var c=document.getElementById('hero-canvas');if(c)mount(c);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
}());
