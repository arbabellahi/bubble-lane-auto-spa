/* Bubble Lane Auto Spa — original decorative WebGL artwork. No network dependencies. */
(function () {
  'use strict';
  var mounted = new WeakMap();
  var TAU = Math.PI * 2;
  var clamp = function (n, lo, hi) { return Math.max(lo, Math.min(hi, n)); };
  var INITIAL_YAW = .82;
  function wrapAngle(value) { return ((value + Math.PI) % TAU + TAU) % TAU - Math.PI; }
  function inViewport(canvas) {
    var r=canvas.getBoundingClientRect();
    return r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<window.innerHeight&&r.left<window.innerWidth;
  }
  // Pointer Events plus pan-y allow horizontal orbiting without trapping page scroll.
  // Keyboard-accessible buttons can dispatch these same actions on the canvas.
  function bindRotation(canvas, request) {
    var state={yaw:0},pointer=null,startX=0,startY=0,origin=0,pending=false,oldTouch=canvas.style.touchAction;
    canvas.style.touchAction='pan-y';
    function release(){
      var captured=pointer;pointer=null;pending=false;
      if(captured!==null&&canvas.hasPointerCapture&&canvas.hasPointerCapture(captured))canvas.releasePointerCapture(captured);
    }
    function down(e){
      if(pointer!==null||e.isPrimary===false||(e.pointerType!=='touch'&&e.button!==0))return;
      pointer=e.pointerId;startX=e.clientX;startY=e.clientY;origin=state.yaw;pending=e.pointerType==='touch';
      if(canvas.setPointerCapture)canvas.setPointerCapture(pointer);
    }
    function move(e){
      if(e.pointerId!==pointer)return;
      var dx=e.clientX-startX,dy=e.clientY-startY;
      if(pending){
        if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
        if(Math.abs(dy)>Math.abs(dx)){release();return;}
        pending=false;
      }
      state.yaw=wrapAngle(origin+dx*.009);request();
    }
    function up(e){if(e.pointerId===pointer)release();}
    function rotate(delta){if(typeof delta!=='number'||!isFinite(delta))return;release();state.yaw=wrapAngle(state.yaw+delta);request();}
    function reset(){release();state.yaw=0;request();}
    function rotateEvent(e){rotate(e.detail&&e.detail.delta);}
    canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('lostpointercapture',up);
    canvas.addEventListener('bubblelane:rotate',rotateEvent);canvas.addEventListener('bubblelane:reset',reset);
    state.rotate=rotate;state.reset=reset;state.destroy=function(){release();canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);canvas.removeEventListener('lostpointercapture',up);canvas.removeEventListener('bubblelane:rotate',rotateEvent);canvas.removeEventListener('bubblelane:reset',reset);canvas.style.touchAction=oldTouch;};
    return state;
  }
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
    var m=mesh(),rings=[],normals=[],steps=4,sides=24,body=sections[0][0]<-2;
    function smooth(a,b,c,d,t){return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);}
    for(var i=0;i<sections.length-1;i++)for(var step=0;step<steps;step++){
      var t=step/steps,a=sections[Math.max(0,i-1)],b=sections[i],c=sections[i+1],d=sections[Math.min(sections.length-1,i+2)],s=[b[0]+(c[0]-b[0])*t];
      for(var k=1;k<4;k++)s[k]=smooth(a[k],b[k],c[k],d[k],t);
      rings.push(s);
    }
    rings.push(sections[sections.length-1]);
    rings=rings.map(function(s){var ring=[],mid=(s[2]+s[3])/2,half=(s[3]-s[2])/2;for(var j=0;j<sides;j++){
      var angle=j/sides*TAU,si=Math.sin(angle),co=Math.cos(angle),z=s[1]*Math.sign(co)*Math.pow(Math.abs(co),.60),y=mid+half*Math.sign(si)*Math.pow(Math.abs(si),.60);
      if(body){[-1.36,1.35].forEach(function(wx){var dx=s[0]-wx;if(Math.abs(dx)<.445){var arch=.415+Math.sqrt(.445*.445-dx*dx),weight=clamp((Math.abs(z)/s[1]-.68)/.22,0,1);y+=Math.max(0,arch-y)*weight;}});}
      ring.push([s[0],y,z]);
    }return ring;});
    rings.forEach(function(r){normals.push(r.map(function(){return [0,0,0];}));});
    function accumulate(i,j,k,l,q,r){var n=norm(cross(sub(rings[k][l],rings[i][j]),sub(rings[q][r],rings[i][j])));[[i,j],[k,l],[q,r]].forEach(function(v){for(var c=0;c<3;c++)normals[v[0]][v[1]][c]+=n[c];});}
    for(var i=0;i<rings.length-1;i++)for(var j=0;j<sides;j++){var n=(j+1)%sides;accumulate(i,j,i+1,j,i+1,n);accumulate(i,j,i+1,n,i,n);}
    normals=normals.map(function(r){return r.map(norm);});
    for(var i=0;i<rings.length-1;i++)for(var j=0;j<sides;j++){var n=(j+1)%sides;tri(m,rings[i][j],rings[i+1][j],rings[i+1][n],normals[i][j],normals[i+1][j],normals[i+1][n]);tri(m,rings[i][j],rings[i+1][n],rings[i][n],normals[i][j],normals[i+1][n],normals[i][n]);}
    [0,rings.length-1].forEach(function(i){var center=[rings[i][0][0],(sections[i===0?0:sections.length-1][2]+sections[i===0?0:sections.length-1][3])/2,0],n=[i===0?-1:1,0,0];for(var j=0;j<sides;j++){var k=(j+1)%sides;if(i===0)tri(m,center,rings[i][k],rings[i][j],n);else tri(m,center,rings[i][j],rings[i][k],n);}});return m;
  }
  function tube(points,radius) {
    var m=mesh(),rings=[],n=8;
    points.forEach(function(p,i){var tangent=norm(sub(points[Math.min(points.length-1,i+1)],points[Math.max(0,i-1)])),u=norm(cross(tangent,[0,1,0])),v=cross(tangent,u),ring=[];for(var j=0;j<n;j++){var a=j/n*TAU,normal=u.map(function(x,k){return x*Math.cos(a)+v[k]*Math.sin(a);});ring.push({p:p.map(function(x,k){return x+normal[k]*radius;}),n:normal});}rings.push(ring);});
    for(var i=0;i<rings.length-1;i++)for(var j=0;j<n;j++){var k=(j+1)%n,a=rings[i][j],b=rings[i+1][j],c=rings[i+1][k],d=rings[i][k];tri(m,a.p,b.p,c.p,a.n,b.n,c.n);tri(m,a.p,c.p,d.p,a.n,c.n,d.n);}return m;
  }
  function panel(a,b,c,d) {var m=mesh();quad(m,a,b,c,d);return m;}
  var VERT='attribute vec3 aPosition;attribute vec3 aNormal;uniform mat4 uModel;uniform mat4 uVP;uniform mat3 uNormal;varying vec3 vPosition;varying vec3 vNormal;void main(){vec4 p=uModel*vec4(aPosition,1.0);vPosition=p.xyz;vNormal=normalize(uNormal*aNormal);gl_Position=uVP*p;}';
  var FRAG='precision mediump float;uniform vec3 uColor;uniform vec3 uEye;uniform float uMetal;uniform float uGlow;uniform float uAlpha;uniform float uBubble;varying vec3 vPosition;varying vec3 vNormal;void main(){vec3 N=normalize(vNormal);vec3 V=normalize(uEye-vPosition);vec3 L=normalize(vec3(3.0,7.0,5.0));vec3 B=normalize(vec3(-5.0,3.0,-4.0));float diffuse=max(dot(N,L),0.0);float blue=max(dot(N,B),0.0);float spec=pow(max(dot(N,normalize(V+L)),0.0),48.0);float rim=pow(1.0-max(dot(N,V),0.0),3.0);vec3 color=uColor*(.34+diffuse*.68)+vec3(.02,.19,.31)*blue+vec3(.84,.93,1.0)*spec*(.25+uMetal*.9)+vec3(.04,.40,.60)*rim*uMetal;float environment=smoothstep(-.12,.35,reflect(-V,N).y);color+=vec3(.28,.40,.48)*environment*uMetal*.25;color=mix(color,uColor,uGlow);float alpha=uAlpha;if(uBubble>.5){color=mix(vec3(.05,.18,.28),vec3(.31,.83,1.0),rim)+vec3(.8,.95,1.0)*spec*.9;alpha=(.045+rim*.68)*uAlpha;}gl_FragColor=vec4(color,alpha);}';

  // A genuine perspective-projected software renderer for browsers without a GPU.
  // The scene remains interactive and uses the same model geometry and lighting math.
  function mountSoftware(canvas) {
    var ctx=canvas.getContext('2d',{alpha:true});
    if(!ctx){canvas.dataset.heroStatus='artwork-fallback';return null;}
    var parts=[],lines=[],dots=[],sceneColors={body:[0,105,235],silver:[211,224,235],glass:[5,15,27],dark:[7,14,23],rubber:[9,12,17],rim:[172,188,207],blue:[0,130,255],cyan:[11,217,242],platform:[11,22,34]};
    var b=box(),cy=cylinder(28),sp=sphere(7,12);
    function add(g,p,s,c,r,metal,glow,car){parts.push({g:g,m:model(p||[0,0,0],s||[1,1,1],r||[0,0,0]),c:typeof c==='string'?sceneColors[c]:c,metal:metal||0,glow:glow||0,car:!!car});}
    function transform(m,p){return [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];}
    function circleLine(radius,y,color,width){for(var i=0;i<64;i++){var a=i/64*TAU,d=(i+1)/64*TAU;lines.push({a:[Math.cos(a)*radius,y,Math.sin(a)*radius],b:[Math.cos(d)*radius,y,Math.sin(d)*radius],color:color,width:width});}}
    add(cy,[0,-.07,0],[3,.22,3],'platform',null,.4);
    circleLine(2.9,.052,'#0bd9f2',1.2);circleLine(2.59,.056,'#205974',.7);
    // Cast-shadow disks sit on the turntable, underneath the car.
    add(cylinder(32),[.03,.052,0],[2.08,.004,1.16],[10,25,36],null,0,1);
    add(cylinder(32),[.03,.055,0],[1.83,.004,.90],[7,19,28],null,0,1);
    add(loft([[-2.16,.68,.34,.66],[-1.87,.94,.30,.85],[-1.36,1.035,.30,.98],[-.50,.91,.31,.90],[.60,.92,.31,.88],[1.35,1.035,.32,.96],[1.95,.82,.36,.72],[2.16,.61,.43,.60]]),null,null,'body',null,.85,0,true);
    add(b,[0,.40,0],[3.45,.12,1.50],'dark',null,.15,0,true);
    add(loft([[-1.43,.76,.83,.92],[-.73,.65,.88,1.30],[.25,.64,.86,1.31],[.98,.75,.80,.90]]),null,null,'glass',null,.92,0,true);
    add(loft([[-.79,.65,1.25,1.31],[-.58,.65,1.30,1.35],[.16,.64,1.30,1.35],[.32,.62,1.25,1.30]]),null,null,'body',null,.90,0,true);
    [-1,1].forEach(function(side){
      add(tube([[-1.28,.98,side*.72],[-.73,1.28,side*.60],[-.52,1.345,side*.56],[.17,1.345,side*.55],[.85,.97,side*.70]],.016),null,null,'body',null,.9,0,true);
      add(tube([[-.90,.83,side*.973],[-.30,.83,side*.927],[.36,.82,side*.936]],.010),null,null,'cyan',null,.7,.30,true);
      add(b,[-.72,.62,side*.958],[.38,.21,.022],'dark',[0,-side*.12,-.17],.4,0,true);
      add(tube([[1.68,.858,side*.86],[1.87,.785,side*.82],[2.075,.69,side*.68],[2.10,.681,side*.53]],.018),null,null,'cyan',null,.3,.9,true);
      add(tube([[1.71,.872,side*.84],[1.88,.800,side*.80],[2.065,.711,side*.68]],.011),null,null,'silver',null,.1,.95,true);
      add(b,[-.70,.615,side*.904],[.012,.33,.012],'dark',null,0,0,true);
      add(b,[-.48,.77,side*.898],[.16,.022,.019],'dark',null,.7,0,true);
      add(sp,[.64,.99,side*.89],[.155,.062,.12],'body',null,.9,0,true);
      add(b,[0,.415,side*.886],[2.45,.018,.030],'dark',null,0,.9,true);
      [-1.36,1.35].forEach(function(x){
      add(torus(.432,.042,Math.PI,28,8),[x,.415,side*.994],[1,1,1],'body',[-Math.PI/2,0,0],.85,0,true);
        add(cy,[x,.415,side*.86],[.385,.23,.385],'rubber',[Math.PI/2,0,0],.10,0,true);
        add(cy,[x,.415,side*.985],[.305,.018,.305],'rim',[Math.PI/2,0,0],.85,0,true);
        add(cylinder(16),[x,.415,side*.997],[.262,.02,.262],'dark',[Math.PI/2,0,0],.3,0,true);
        for(var j=0;j<7;j++){var a=j/7*TAU;add(b,[x+Math.cos(a)*.14,.415+Math.sin(a)*.14,side*1.020],[.265,.026,.018],'silver',[0,0,a],.85,0,true);}
        add(cylinder(10),[x,.415,side*1.033],[.062,.02,.062],'silver',[Math.PI/2,0,0],.7,.5,true);
      });
      add(b,[-2.139,.626,side*.48],[.037,.035,.33],[255,64,83],null,0,.85,true);
    });
    add(b,[2.174,.515,0],[.035,.085,.82],'dark',null,.3,0,true);
    // Bake fixed model transforms once. Orbiting changes only the camera.
    var faces=[];
    parts.forEach(function(part){var nm=normalMatrix(part.m);for(var i=0;i<part.g.p.length;i+=9){var a=transform(part.m,part.g.p.slice(i,i+3)),c=transform(part.m,part.g.p.slice(i+3,i+6)),d=transform(part.m,part.g.p.slice(i+6,i+9)),nx=(part.g.n[i]+part.g.n[i+3]+part.g.n[i+6])/3,ny=(part.g.n[i+1]+part.g.n[i+4]+part.g.n[i+7])/3,nz=(part.g.n[i+2]+part.g.n[i+5]+part.g.n[i+8])/3;var n=norm([nm[0]*nx+nm[3]*ny+nm[6]*nz,nm[1]*nx+nm[4]*ny+nm[7]*nz,nm[2]*nx+nm[5]*ny+nm[8]*nz]);var ns=[0,3,6].map(function(offset){var x=part.g.n[i+offset],y=part.g.n[i+offset+1],z=part.g.n[i+offset+2];return norm([nm[0]*x+nm[3]*y+nm[6]*z,nm[1]*x+nm[4]*y+nm[7]*z,nm[2]*x+nm[5]*y+nm[8]*z]);});faces.push({v:[a,c,d],n:n,ns:ns,c:part.c,metal:part.metal,glow:part.glow,car:part.car});}});
    var reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),visible=!window.IntersectionObserver||inViewport(canvas),dead=false,raf=0,lastFrame=0;
    var light=norm([3,7,5]),back=norm([-5,3,-4]),rasterKey='',rasterImage=null,zBuffer=null;
    function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
    function rotate(p,cos,sin){return [p[0]*cos+p[2]*sin,p[1],-p[0]*sin+p[2]*cos];}
    function render(now){raf=0;if(dead||!visible||document.hidden)return;
      // During a drag, cap software rasterization at 24 FPS. Idle scenes stop.
      if(!reduced.matches&&now-lastFrame<41){raf=requestAnimationFrame(render);return;}lastFrame=now;
      var rect=canvas.getBoundingClientRect(),resolutionCap=rect.width<500?420:600,dpr=Math.min(window.devicePixelRatio||1,resolutionCap/Math.max(rect.width,rect.height)),w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      var t=0,yaw=INITIAL_YAW+controls.yaw,dist=w/h<.85?10.0:7.4,eye=[Math.sin(yaw)*dist,2.95,Math.cos(yaw)*dist],nextRasterKey=w+'x'+h+':'+yaw.toFixed(4)+':'+eye[1].toFixed(4);
      // Resize/visibility observers may request the same frame twice. Keep the
      // existing pixels instead of repeating projection, lighting and sorting.
      if(nextRasterKey===rasterKey&&rasterImage)return;
      ctx.clearRect(0,0,w,h);
      var forward=norm(sub([0,.68,0],eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward),f=h/(2*Math.tan(18*Math.PI/180));
      function project(p){var q=sub(p,eye),z=dot(q,forward);return [w*.5+dot(q,right)*f/z,h*.5-dot(q,up)*f/z,z];}
      var ca=1,sa=0,items=[];
      faces.forEach(function(face){var v=face.car?face.v.map(function(p){return rotate(p,ca,sa);}):face.v,n=face.car?rotate(face.n,ca,sa):face.n,center=[(v[0][0]+v[1][0]+v[2][0])/3,(v[0][1]+v[1][1]+v[2][1])/3,(v[0][2]+v[1][2]+v[2][2])/3],toEye=norm(sub(eye,center));
        if(dot(n,toEye)<-.035)return;
        var p=v.map(project),depth=(p[0][2]+p[1][2]+p[2][2])/3;if(depth<.1)return;
        var vertexColors=face.ns.map(function(normal,index){
          var toEye=norm(sub(eye,v[index])),diffuse=Math.max(0,dot(normal,light)),blue=Math.max(0,dot(normal,back)),half=norm([toEye[0]+light[0],toEye[1]+light[1],toEye[2]+light[2]]),spec=Math.pow(Math.max(0,dot(normal,half)),36)*face.metal,rim=Math.pow(1-Math.max(0,dot(normal,toEye)),3)*face.metal;
          return face.c.map(function(c,i){var value=c*(.38+.64*diffuse)+[3,21,36][i]*blue+[130,155,175][i]*spec+[5,31,49][i]*rim;return clamp(value*(1-face.glow)+c*face.glow,0,255);});
        });
        items.push({type:'face',p:p,depth:depth,rgb:vertexColors[2],vertexColors:vertexColors});
      });
      lines.forEach(function(line){var a=project(line.a),b=project(line.b);items.push({type:'line',a:a,b:b,color:line.color,width:line.width*dpr,depth:(a[2]+b[2])/2-.012});});
      dots.forEach(function(bubble){var p=bubble.p.slice();p[1]+=.12*Math.sin(t*.7+bubble.phase);p[0]+=.045*Math.cos(t*.4+bubble.phase);var q=project(p);items.push({type:'bubble',p:q,r:bubble.r*f/q[2],depth:q[2]});});
      // Per-pixel reciprocal depth eliminates triangle-order artifacts between body,
      // roof, wheels, and the platform. Cache the solid scene while its camera is still.
      if(nextRasterKey!==rasterKey||!rasterImage){
        rasterKey=nextRasterKey;rasterImage=ctx.createImageData(w,h);zBuffer=new Float32Array(w*h);
        var pixels=rasterImage.data;
        items.forEach(function(item){if(item.type!=='face')return;
          var a=item.p[0],b=item.p[1],c=item.p[2],den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<.00001)return;
          var minX=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),maxX=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0]))),minY=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),maxY=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
          var dx0=(b[1]-c[1])/den,dy0=(c[0]-b[0])/den,dx1=(c[1]-a[1])/den,dy1=(a[0]-c[0])/den;
          var start0=dx0*(minX+.5-c[0])+dy0*(minY+.5-c[1]),start1=dx1*(minX+.5-c[0])+dy1*(minY+.5-c[1]),iza=1/a[2],izb=1/b[2],izc=1/c[2],red=item.rgb[0],green=item.rgb[1],blue=item.rgb[2],v0=item.vertexColors[0],v1=item.vertexColors[1],dr0=v0[0]-red,dr1=v1[0]-red,dg0=v0[1]-green,dg1=v1[1]-green,db0=v0[2]-blue,db1=v1[2]-blue;
          for(var y=minY;y<=maxY;y++){var wa=start0,wb=start1,index=y*w+minX;for(var x=minX;x<=maxX;x++,index++,wa+=dx0,wb+=dx1){var wc=1-wa-wb;if(wa<-.000001||wb<-.000001||wc<-.000001)continue;var invZ=wa*iza+wb*izb+wc*izc;if(invZ<=zBuffer[index])continue;zBuffer[index]=invZ;var pi=index*4;pixels[pi]=red+wa*dr0+wb*dr1;pixels[pi+1]=green+wa*dg0+wb*dg1;pixels[pi+2]=blue+wa*db0+wb*db1;pixels[pi+3]=255;}start0+=dy0;start1+=dy1;}
        });
      }
      ctx.putImageData(rasterImage,0,0);
      items.sort(function(a,b){return b.depth-a.depth;});
      items.forEach(function(item){
        if(item.type==='face')return;
        if(item.type==='line'){var lx=item.b[0]-item.a[0],ly=item.b[1]-item.a[1],steps=Math.max(1,Math.ceil(Math.max(Math.abs(lx),Math.abs(ly)))),pen=false;ctx.beginPath();for(var li=0;li<=steps;li++){var lt=li/steps,sx=item.a[0]+lx*lt,sy=item.a[1]+ly*lt,ix=Math.round(sx),iy=Math.round(sy),lineInvZ=(1-lt)/item.a[2]+lt/item.b[2],clear=ix>=0&&iy>=0&&ix<w&&iy<h&&lineInvZ+.00008>=zBuffer[iy*w+ix];if(clear){if(pen)ctx.lineTo(sx,sy);else ctx.moveTo(sx,sy);pen=true;}else pen=false;}ctx.strokeStyle=item.color;ctx.lineWidth=item.width;ctx.stroke();}
        else{var x=item.p[0],y=item.p[1],r=item.r;var g=ctx.createRadialGradient(x-r*.33,y-r*.38,r*.07,x,y,r);g.addColorStop(0,'rgba(228,252,255,.70)');g.addColorStop(.12,'rgba(99,225,255,.14)');g.addColorStop(.67,'rgba(18,168,255,.025)');g.addColorStop(.94,'rgba(85,203,255,.35)');g.addColorStop(1,'rgba(138,226,255,.65)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.beginPath();ctx.arc(x-r*.06,y-r*.06,r*.73,Math.PI*1.15,Math.PI*1.61);ctx.strokeStyle='rgba(229,252,255,.67)';ctx.lineWidth=Math.max(1,r*.035);ctx.stroke();}
      });
      // An idle studio has no animation loop; interaction or resizing requests one frame.
    }
    function request(){if(!raf&&!dead&&visible&&!document.hidden)raf=requestAnimationFrame(render);}
    function stop(){if(raf)cancelAnimationFrame(raf);raf=0;}
    function visibility(){document.hidden?stop():request();}
    function motionChange(){stop();request();}
    var controls=bindRotation(canvas,request);
    document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',motionChange);
    var io=window.IntersectionObserver?new IntersectionObserver(function(entries){visible=entries[0].isIntersecting;visible?request():stop();},{rootMargin:'0px',threshold:0}):null;if(io)io.observe(canvas);
    var ro=window.ResizeObserver?new ResizeObserver(request):null;if(ro)ro.observe(canvas);else window.addEventListener('resize',request);
    var api={destroy:function(){dead=true;stop();controls.destroy();if(io)io.disconnect();if(ro)ro.disconnect();window.removeEventListener('resize',request);document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',motionChange);canvas.parentElement.classList.remove('hero-3d-ready');mounted.delete(canvas);},render:request,rotate:controls.rotate,reset:controls.reset};
    mounted.set(canvas,api);canvas.dataset.heroStatus='software-3d-ready';canvas.parentElement.classList.add('hero-3d-ready');canvas.dispatchEvent(new CustomEvent('bubblelane:hero-ready',{bubbles:true}));request();return api;
  }

  function mount(canvas) {
    if(!canvas || mounted.has(canvas)) return mounted.get(canvas)||null;
    canvas.dataset.heroStatus='initializing';
    var gl;
    try{gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:'low-power'});}catch(e){gl=null;}
    if(!gl)return mountSoftware(canvas);
    var vs,fs,program,resources=[];
    function shader(type,code){var s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){var message=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(message);}return s;}
    try{vs=shader(gl.VERTEX_SHADER,VERT);fs=shader(gl.FRAGMENT_SHADER,FRAG);program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('WebGL program link failed');}catch(e){if(program)gl.deleteProgram(program);if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);var replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);return mountSoftware(replacement);}
    gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
    var attrs={p:gl.getAttribLocation(program,'aPosition'),n:gl.getAttribLocation(program,'aNormal')},uniforms={};
    ['Model','VP','Normal','Color','Eye','Metal','Glow','Alpha','Bubble'].forEach(function(n){uniforms[n]=gl.getUniformLocation(program,'u'+n);});
    function upload(data){var p=gl.createBuffer(),n=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,p);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data.p),gl.STATIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,n);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data.n),gl.STATIC_DRAW);resources.push(p,n);return {p:p,n:n,count:data.p.length/3};}
    var geometries={box:upload(box()),sphere:upload(sphere()),cylinder:upload(cylinder()),ring:upload(torus(2.88,.013)),innerRing:upload(torus(2.57,.012)),wheelRing:upload(torus(.28,.018))};
    var objects=[];
    var colors={blue:[0,.51,1],cyan:[.04,.85,.95],silver:[.83,.88,.92],body:[0,.41,.92],dark:[.027,.055,.09],glass:[.020,.059,.106],rubber:[.035,.047,.067],rim:[.67,.74,.81],platform:[.043,.086,.133]};
    function add(g,p,s,c,rot,metal,glow,group,alpha){var o={g:typeof g==='string'?geometries[g]:upload(g),p:p||[0,0,0],s:s||[1,1,1],c:typeof c==='string'?colors[c]:c,r:rot||[0,0,0],metal:metal||0,glow:glow||0,group:group||'',alpha:alpha===undefined?1:alpha};o.matrix=model(o.p,o.s,o.r);o.normal=normalMatrix(o.matrix);objects.push(o);return o;}
    add('cylinder',[0,-.08,0],[3.0,.22,3.0],'platform',null,.6);
    add('cylinder',[.03,.038,0],[2.22,.004,1.18],[.018,.035,.055],null,0,1);
    add('cylinder',[.03,.042,0],[1.90,.004,.91],[.012,.025,.039],null,0,1);
    add('ring',[0,.055,0],[1,1,1],'cyan',null,0,.85);
    add('innerRing',[0,.058,0],[1,1,1],[.08,.25,.34],null,0,.6);
    for(var tick=0;tick<12;tick++){var ta=tick/12*TAU;add('box',[Math.cos(ta)*2.72,.064,Math.sin(ta)*2.72],[.11,.008,.025],tick%4===0?'cyan':[.10,.25,.32],[0,-ta,0],0,.9);}
    // A compact, original car sculpture; never presented as a customer's vehicle.
    add(loft([[-2.16,.68,.34,.66],[-1.87,.94,.30,.85],[-1.36,1.035,.30,.98],[-.50,.91,.31,.90],[.60,.92,.31,.88],[1.35,1.035,.32,.96],[1.95,.82,.36,.72],[2.16,.61,.43,.60]]),null,null,'body',null,.9,0,'car');
    add('box',[.0,.41,0],[3.45,.16,1.52],'dark',null,.25,0,'car');
    add(loft([[-1.43,.76,.83,.92],[-.73,.65,.88,1.30],[.25,.64,.86,1.31],[.98,.75,.80,.90]]),null,null,'glass',null,.95,0,'car');
    add(loft([[-.79,.65,1.25,1.31],[-.58,.65,1.30,1.35],[.16,.64,1.30,1.35],[.32,.62,1.25,1.30]]),null,null,'body',null,.95,0,'car');
    // Hood and hatch catch the studio light.
    // Window pillars, doors, side light, mirrors.
    [-1,1].forEach(function(side){
      add(tube([[-1.28,.98,side*.72],[-.73,1.28,side*.60],[-.52,1.345,side*.56],[.17,1.345,side*.55],[.85,.97,side*.70]],.016),null,null,'body',null,.9,0,'car');
      add(tube([[-.90,.83,side*.973],[-.30,.83,side*.927],[.36,.82,side*.936]],.010),null,null,'cyan',null,.7,.30,'car');
      add('box',[-.72,.62,side*.958],[.38,.21,.022],'dark',[0,-side*.12,-.17],.4,0,'car');
      add(tube([[1.68,.858,side*.86],[1.87,.785,side*.82],[2.075,.69,side*.68],[2.10,.681,side*.53]],.018),null,null,'cyan',null,.3,.9,'car');
      add(tube([[1.71,.872,side*.84],[1.88,.800,side*.80],[2.065,.711,side*.68]],.011),null,null,'silver',null,.1,.95,'car');
      add('box',[-.70,.615,side*.904],[.012,.33,.012],'dark',null,0,0,'car');
      add('box',[-.48,.77,side*.898],[.16,.022,.019],'dark',null,.7,0,'car');
      add('sphere',[.64,.99,side*.89],[.155,.062,.12],'body',null,.85,0,'car');
      add('box',[.0,.415,side*.886],[2.45,.018,.030],'dark',null,0,.85,'car');
      [-1.36,1.35].forEach(function(x){
      add(torus(.432,.042,Math.PI,28,8),[x,.415,side*.994],[1,1,1],'body',[-Math.PI/2,0,0],.85,0,'car');
        add('cylinder',[x,.415,side*.86],[.385,.23,.385],'rubber',[Math.PI/2,0,0],.12,0,'car');
        add('cylinder',[x,.415,side*.985],[.305,.018,.305],'rim',[Math.PI/2,0,0],.85,0,'car');
        add('cylinder',[x,.415,side*.997],[.262,.020,.262],'dark',[Math.PI/2,0,0],.25,0,'car');
        add('wheelRing',[x,.415,side*1.014],[1,1,1],'silver',[Math.PI/2,0,0],.8,0,'car');
        for(var sp=0;sp<7;sp++){var a=sp/7*TAU;add('box',[x+Math.cos(a)*.14,.415+Math.sin(a)*.14,side*1.020],[.265,.026,.018],'silver',[0,0,a],.85,0,'car');}
        add('cylinder',[x,.415,side*1.033],[.065,.020,.065],'silver',[Math.PI/2,0,0],.7,.3,'car');
      });
    });
    add('box',[2.174,.515,0],[.035,.085,.82],'dark',null,.3,0,'car');
    [-1,1].forEach(function(side){
      add('box',[-2.139,.626,side*.48],[.037,.035,.33],[1,.18,.22],null,0,.85,'car');
    });
    var reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),visible=!window.IntersectionObserver||inViewport(canvas),dead=false,contextUnavailable=false,raf=0;
    function resize(){var r=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.6),w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}gl.viewport(0,0,w,h);}
    // The sculpture is static; orbit controls change only the camera. Reuse its
    // model/normal matrices instead of allocating them for every draw call.
    function drawObject(o){gl.bindBuffer(gl.ARRAY_BUFFER,o.g.p);gl.enableVertexAttribArray(attrs.p);gl.vertexAttribPointer(attrs.p,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,o.g.n);gl.enableVertexAttribArray(attrs.n);gl.vertexAttribPointer(attrs.n,3,gl.FLOAT,false,0,0);gl.uniformMatrix4fv(uniforms.Model,false,o.matrix);gl.uniformMatrix3fv(uniforms.Normal,false,o.normal);gl.uniform3fv(uniforms.Color,o.c);gl.uniform1f(uniforms.Metal,o.metal||0);gl.uniform1f(uniforms.Glow,o.glow||0);gl.uniform1f(uniforms.Alpha,o.alpha===undefined?1:o.alpha);gl.uniform1f(uniforms.Bubble,o.bubble?1:0);gl.drawArrays(gl.TRIANGLES,0,o.g.count);}
    function render(){
      raf=0;if(dead||contextUnavailable||!visible||document.hidden)return;resize();
      var aspect=canvas.width/canvas.height,yaw=INITIAL_YAW+controls.yaw,dist=aspect<.85?10.0:7.4,eye=[Math.sin(yaw)*dist,2.95,Math.cos(yaw)*dist];
      var vp=multiply(perspective(36*Math.PI/180,aspect,.1,50),view(eye,[0,.68,0]));
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(uniforms.VP,false,vp);gl.uniform3fv(uniforms.Eye,eye);
      objects.forEach(function(o){drawObject(o);});
      // Draw only on demand, including when reduced motion is requested.
    }
    function request(){if(!raf&&!dead&&!contextUnavailable&&visible&&!document.hidden)raf=requestAnimationFrame(render);}
    function stop(){if(raf)cancelAnimationFrame(raf);raf=0;}
    function visibility(){document.hidden?stop():request();}
    function motionChange(){stop();request();}
    function contextLost(e){e.preventDefault();contextUnavailable=true;stop();canvas.dataset.heroStatus='recovering';canvas.parentElement.classList.remove('hero-3d-ready');}
    function contextRestored(){
      if(dead)return;
      var yaw=controls.yaw;
      // GPU resources are invalid after restoration. Rebuild the same scene,
      // retaining the visitor's chosen viewing angle and existing controls.
      api.destroy();
      var restored=mount(canvas);
      if(restored)restored.rotate(yaw);
    }
    var controls=bindRotation(canvas,request);
    canvas.addEventListener('webglcontextlost',contextLost);canvas.addEventListener('webglcontextrestored',contextRestored);document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',motionChange);
    var observer=window.IntersectionObserver?new IntersectionObserver(function(entries){visible=entries[0].isIntersecting;visible?request():stop();},{rootMargin:'0px',threshold:0}):null;if(observer)observer.observe(canvas);
    var ro=window.ResizeObserver?new ResizeObserver(request):null;if(ro)ro.observe(canvas);else window.addEventListener('resize',request);
    var api={destroy:function(){dead=true;stop();controls.destroy();if(observer)observer.disconnect();if(ro)ro.disconnect();window.removeEventListener('resize',request);canvas.removeEventListener('webglcontextlost',contextLost);canvas.removeEventListener('webglcontextrestored',contextRestored);document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',motionChange);resources.forEach(function(b){gl.deleteBuffer(b);});gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);canvas.parentElement.classList.remove('hero-3d-ready');mounted.delete(canvas);},render:request,rotate:controls.rotate,reset:controls.reset};
    mounted.set(canvas,api);canvas.dataset.heroStatus='webgl-ready';canvas.parentElement.classList.add('hero-3d-ready');canvas.dispatchEvent(new CustomEvent('bubblelane:hero-ready',{bubbles:true}));request();return api;
  }
  window.BubbleLaneHero={mount:mount};
  function boot(){
    document.querySelectorAll('#hero-canvas, #studio-canvas, [data-bubblelane-3d]').forEach(function(canvas){
      // The optional studio starts hidden. Its mode control mounts it on demand,
      // so loading the homepage never builds a scene the visitor has not opened.
      if(!canvas.closest('[hidden]'))mount(canvas);
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
}());
