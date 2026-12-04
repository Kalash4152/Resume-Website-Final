(() => {
  "use strict";
  const stage = document.querySelector(".chip-stage");
  if (!stage) return;
  const view = stage.querySelector(".chip-view");
  const canvas = view.querySelector("canvas");
  const tip = view.querySelector(".chip-tip");
  const controls = [...stage.querySelectorAll("[data-block]")];
  const copy = document.querySelector(".hero-content");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const descriptions = {
    projects: "Selected engineering work", experience: "Internships and industry work",
    skills: "Design and verification tools", about: "Engineering background",
    research: "Digital hardware interests", contact: "Contact details and PDF resume"
  };
  let panel, opener, highlight, activate;
  function closePanel(restoreFocus) {
    if (!panel) return;
    panel.hidden = true;
    opener.setAttribute("aria-expanded", "false");
    copy.hidden = false;
    panel = null;
    if (restoreFocus) opener.focus({preventScroll:true});
    highlight?.(null);
  }
  function openDestination(control) {
    if (panel && opener === control) {closePanel(true);return;}
    closePanel(false);
    const id = control.getAttribute("aria-controls");
    if (id) {
      panel = document.getElementById(id);
      opener = control;
      copy.hidden = true;
      panel.hidden = false;
      control.setAttribute("aria-expanded", "true");
      panel.querySelector("h2").focus({preventScroll:true});
      if (innerWidth <= 768) panel.scrollIntoView({block:"center",behavior:"instant"});
      highlight?.(control.dataset.block);
    } else {
      const dest = document.querySelector(control.hash);
      if (dest) {
        history.pushState(null,"",control.hash);
        dest.scrollIntoView({behavior:motion.matches ? "instant" : "smooth"});
      }
    }
  }
  controls.forEach(control => {
    control.addEventListener("click", e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (activate) activate(control); else openDestination(control);
    });
    control.addEventListener("focus", () => highlight?.(control.dataset.block));
    control.addEventListener("blur", () => highlight?.(panel ? opener.dataset.block : null));
  });
  document.querySelectorAll(".chip-panel button").forEach(b => b.onclick = () => closePanel(true));
  document.addEventListener("keydown", e => {if (e.key === "Escape") closePanel(true);});
  if (location.protocol === "file:" || !window.THREE?.GLTFLoader || !THREE.DRACOLoader ||
      (navigator.deviceMemory <= 2 && navigator.hardwareConcurrency <= 2)) return;
  let renderer, flight;
  try {
    const options={alpha:true,antialias:true,powerPreference:"low-power"};
    const context=canvas.getContext("webgl2",options)||canvas.getContext("webgl",options);
    if (!context) return;
    renderer = new THREE.WebGLRenderer({canvas,context,...options});
  }
  catch { return; }
  renderer.setClearColor(0,0);
  renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth < 768 ? 1.5 : 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.26;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-4,4,3,-3,.1,60);
  const key = new THREE.DirectionalLight(0xffffff,1.68);
  key.position.set(-2,5,3); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe2a8,1.1);
  rim.position.set(3,2,-3); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xffffff,0x1a1a1a,.53));
  const fill = new THREE.DirectionalLight(0xfff3e4,.55);
  fill.position.set(-1,2,4); scene.add(fill);
  let environment;
  new THREE.RGBELoader().load("assets/3d/studio.hdr", texture=>{
    if (!failed && !window.buildPQChip) {
      const generator=new THREE.PMREMGenerator(renderer);
      environment=generator.fromEquirectangular(texture);
      scene.environment=environment.texture;
      generator.dispose();schedule();
    }
    texture.dispose();
  });
  const decoder = new THREE.DRACOLoader().setDecoderPath("js/hero/vendor/draco/").setWorkerLimit(1);
  const loader = new THREE.GLTFLoader().setDRACOLoader(decoder);
  const blocks = new Map();
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  const projected = new THREE.Vector3(), look = new THREE.Vector3();
  const baseYaw = .36, basePolar = .73;
  let yaw=baseYaw, polar=basePolar, wantedYaw=yaw, wantedPolar=polar;
  let selected=null, lastUse=performance.now(), highlightedAt=0, loadedAt=0;
  let dragging=null, zoom=null, visible=true, frame=0, ready=false, failed=false;
  function fallback() {
    failed=true; ready=false;flight?.finish("fallback");
    cancelAnimationFrame(frame); frame=0;
    stage.classList.remove("chip-live"); tip.hidden=true;
    activate=null; highlight=null;
    decoder.dispose(); environment?.dispose(); renderer.dispose();
  }
  canvas.addEventListener("webglcontextlost", e=>{e.preventDefault();fallback();},{once:true});
  function schedule() {
    if ((ready || flight) && (visible || flight) && !document.hidden && !frame) frame=requestAnimationFrame(draw);
  }
  function resize() {
    const w=view.clientWidth,h=view.clientHeight;
    if (!w || !h || failed) return;
    const aspect=w/h, height=Math.max(4.7,6.72/aspect);
    camera.left=-height*aspect/2;camera.right=-camera.left;
    camera.top=height/2;camera.bottom=-camera.top;
    camera.updateProjectionMatrix(); if(!flight) renderer.setSize(w,h,false);schedule();
  }
  new ResizeObserver(resize).observe(view);
  new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;
    if (!visible && !flight) {cancelAnimationFrame(frame);frame=0;} else schedule();
  }).observe(stage);
  document.addEventListener("visibilitychange",schedule);
  motion.addEventListener("change",schedule);
  function hit(e) {
    const r=canvas.getBoundingClientRect();
    pointer.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
    ray.setFromCamera(pointer,camera);
    return ray.intersectObjects([...blocks.values()].map(b=>b.mesh))[0]?.object.userData.block;
  }
  highlight = id => {
    if (id===selected) return;
    selected=id; highlightedAt=performance.now();
    for (const [slug,b] of blocks) {
      b.edge.visible=slug===id;
      b.mesh.material.emissive.setHex(slug===id ? 0x2a1f05 : 0);
    }
    tip.hidden=!id;
    if(id) {
      const c=controls.find(c=>c.dataset.block===id);
      tip.replaceChildren(c.textContent);
      const sub=document.createElement("small");sub.textContent=descriptions[id];tip.append(sub);
    }
    canvas.style.cursor=id ? "pointer" : "grab";
    schedule();
  };
  /* ---- gold and ivory finish (matches the PQ-Attest explorer chip) ---- */
  function goldFinish(root){
    const lin=hex=>new THREE.Color(hex).convertSRGBToLinear();
    const paint={
      "Dark glass-epoxy solder mask":{c:0x0d120e,r:.42,m:.25},
      "Passivated silicon":{c:0x121212,r:.28,m:.6},
      "Masked copper routing":{c:0x8a6a2a,r:.32,m:.85},
      "Laminate edge":{c:0xb8913f,r:.3,m:.9},
      "Immersion-gold lands":{c:0xd9b45a,r:.22,m:.95},
      "MLCC ceramic":{c:0xd8cfbd,r:.38,m:.05},
      "Nickel-plated terminations":{c:0xcfcfcf,r:.2,m:.95},
      "Reflowed SAC solder":{c:0xbfc3c7,r:.22,m:.95}
    };
    root.traverse(o=>{
      if(!o.isMesh||!o.material) return;
      const m=o.material, p=paint[m.name];
      if(p){ m.color=lin(p.c); m.roughness=p.r; m.metalness=p.m; m.needsUpdate=true; return; }
      if(m.map){
        // die artwork: keep its detail, remap its tones to graphite, gold and ivory
        m.onBeforeCompile=sh=>{
          sh.fragmentShader=sh.fragmentShader.replace("#include <map_fragment>",`#include <map_fragment>
            float lum=dot(diffuseColor.rgb,vec3(0.2126,0.7152,0.0722));
            vec3 deep=vec3(0.018,0.016,0.012), gold=vec3(0.52,0.37,0.12), ivory=vec3(0.86,0.80,0.66);
            diffuseColor.rgb=mix(mix(deep,gold,smoothstep(0.004,0.06,lum)),ivory,smoothstep(0.05,0.30,lum));`);
        };
        m.customProgramCacheKey=()=>"gold-die";
        m.metalness=Math.min(m.metalness??.5,.55); m.needsUpdate=true;
      }
    });
  }
  /* ---- particle assembly: the chip forms out of a swirling particle cloud ---- */
  let asm=null, introDone=!!window.__introDone || !document.documentElement.classList.contains("intro-on");
  window.addEventListener("intro:done",()=>{introDone=true;schedule();});
  const clipPlane=new THREE.Plane(new THREE.Vector3(-1,0,0),-100);
  function buildParticles(root){
    const count = innerWidth<768 ? 36000 : 90000;
    const tris=[]; let total=0;
    const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),ab=new THREE.Vector3(),ac=new THREE.Vector3();
    root.traverse(m=>{
      if(!m.isMesh||!m.geometry.attributes.position) return;
      const pos=m.geometry.attributes.position, idx=m.geometry.index, n=(idx?idx.count:pos.count)/3;
      const col=(m.material&&m.material.color)?m.material.color.clone():new THREE.Color(1,1,1);
      const step=Math.max(1,Math.floor(n/40000));
      for(let t=0;t<n;t+=step){
        const i0=idx?idx.getX(3*t):3*t,i1=idx?idx.getX(3*t+1):3*t+1,i2=idx?idx.getX(3*t+2):3*t+2;
        a.fromBufferAttribute(pos,i0).applyMatrix4(m.matrixWorld);
        b.fromBufferAttribute(pos,i1).applyMatrix4(m.matrixWorld);
        c.fromBufferAttribute(pos,i2).applyMatrix4(m.matrixWorld);
        const area=ab.subVectors(b,a).cross(ac.subVectors(c,a)).length()/2*step;
        if(area<=0) continue;
        total+=area; tris.push(total,a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z,col.r,col.g,col.b);
      }
    });
    if(!tris.length) return null;
    const T=tris.length/13, target=new Float32Array(count*3), start=new Float32Array(count*3),
      color=new Float32Array(count*3), delay=new Float32Array(count), size=new Float32Array(count);
    const box=new THREE.Box3().setFromObject(root), ctr=box.getCenter(new THREE.Vector3()), span=box.getSize(new THREE.Vector3()).length();
    const lemon=new THREE.Color(0xd4af37), white=new THREE.Color(0xffffff), tmp=new THREE.Color();
    for(let i=0;i<count;i++){
      const r=Math.random()*total; let lo=0,hi=T-1;
      while(lo<hi){const mid=(lo+hi)>>1; if(tris[mid*13]<r) lo=mid+1; else hi=mid;}
      const o=lo*13; let u=Math.random(),v=Math.random(); if(u+v>1){u=1-u;v=1-v;}
      for(let k=0;k<3;k++) target[3*i+k]=tris[o+1+k]+u*(tris[o+4+k]-tris[o+1+k])+v*(tris[o+7+k]-tris[o+1+k]);
      // start: a wide swirling cloud around the chip
      const ang=Math.random()*Math.PI*2, rad=span*(0.12+Math.pow(Math.random(),0.7)*0.36), h=(Math.random()-0.5)*span*0.35;
      start[3*i]=ctr.x+Math.cos(ang)*rad; start[3*i+1]=ctr.y+h; start[3*i+2]=ctr.z+Math.sin(ang)*rad;
      const roll=Math.random();
      tmp.setRGB(tris[o+10],tris[o+11],tris[o+12]).lerp(white,0.35);
      if(roll<0.12) tmp.copy(lemon); else if(roll<0.22) tmp.copy(white);
      color[3*i]=tmp.r;color[3*i+1]=tmp.g;color[3*i+2]=tmp.b;
      // particles nearer the centre settle first: the chip builds outward
      const dd=Math.hypot(target[3*i]-ctr.x,target[3*i+2]-ctr.z)/(span*0.5);
      delay[i]=Math.min(1.25,dd*0.95)+Math.random()*0.45;
      size[i]=0.8+Math.random()*1.2;
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.BufferAttribute(target,3));
    g.setAttribute("aStart",new THREE.BufferAttribute(start,3));
    g.setAttribute("aColor",new THREE.BufferAttribute(color,3));
    g.setAttribute("aDelay",new THREE.BufferAttribute(delay,1));
    g.setAttribute("aSize",new THREE.BufferAttribute(size,1));
    const mat=new THREE.ShaderMaterial({
      uniforms:{uT:{value:0},uPx:{value:renderer.getPixelRatio()},uFade:{value:1},uCtr:{value:ctr}},
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      vertexShader:`
        uniform float uT; uniform float uPx; uniform float uFade; uniform vec3 uCtr;
        attribute vec3 aStart; attribute vec3 aColor; attribute float aDelay; attribute float aSize;
        varying vec3 vColor; varying float vA;
        vec3 rotY(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
        void main(){
          float t=clamp((uT-aDelay)/1.9,0.0,1.0);
          float e=t*t*(3.0-2.0*t); e=e*e*(3.0-2.0*e);
          float swirl=(1.0-e)*(3.2+aDelay*2.0)+uT*0.55*(1.0-e);
          vec3 s=uCtr+rotY(aStart-uCtr,swirl);
          s.y+=sin(uT*1.7+aDelay*9.0)*0.25*(1.0-e);
          vec3 p=mix(s,position,e);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
          gl_PointSize=aSize*uPx*(1.0+0.8*(1.0-e));
          vColor=aColor; vA=(0.25+0.75*e)*uFade*smoothstep(0.0,0.6,uT);
        }`,
      fragmentShader:`
        varying vec3 vColor; varying float vA;
        void main(){ vec2 c=gl_PointCoord-0.5; float d=dot(c,c); if(d>0.25) discard;
          gl_FragColor=vec4(vColor, vA*(1.0-d*3.2)); }`
    });
    const pts=new THREE.Points(g,mat); pts.frustumCulled=false; pts.renderOrder=20;
    return {pts,mat,box};
  }
  function solidMaterials(fn){
    scene.traverse(o=>{ if((o.isMesh||o.isInstancedMesh)&&o.material&&!o.material.isShaderMaterial){
      (Array.isArray(o.material)?o.material:[o.material]).forEach(fn);} });
  }
  function hideSolid(){
    renderer.localClippingEnabled=true;
    solidMaterials(m=>{m.clippingPlanes=[clipPlane];m.needsUpdate=true;});
    clipPlane.constant=asm.box.min.x-0.05;
  }
  function startAssembly(now){ asm.started=now; scene.add(asm.pts); }
  function stepAssembly(now){
    if(!asm.started){ if(introDone) startAssembly(now); else { clipPlane.constant=asm.box.min.x-0.05; return; } }
    const t=(now-asm.started)/1000;
    stage.dataset.assembly=t.toFixed(2);
    asm.mat.uniforms.uT.value=t;
    // solid chip sweeps in once most particles have landed
    const sweep=Math.min(1,Math.max(0,(t-2.9)/1.1)), sw=sweep*sweep*(3-2*sweep);
    clipPlane.constant=asm.box.min.x-0.05+(asm.box.max.x-asm.box.min.x+0.1)*sw;
    asm.mat.uniforms.uFade.value=1-Math.min(1,Math.max(0,(t-3.3)/1.0));
    if(t>4.4){
      scene.remove(asm.pts); asm.pts.geometry.dispose(); asm.mat.dispose();
      solidMaterials(m=>{m.clippingPlanes=null;m.needsUpdate=true;});
      renderer.localClippingEnabled=false; asm=null;
    }
  }
  function draw(now) {
    frame=0;
    if(flight){flight.draw(now);schedule();return;}
    if (!ready || !visible || document.hidden) return;
    if (asm) stepAssembly(now);
    yaw+=(wantedYaw-yaw)*.17;polar+=(wantedPolar-polar)*.17;
    const idle=motion.matches||dragging||selected||now-lastUse<4000 ? 0 : .13*Math.sin((now-lastUse-4000)*Math.PI/7000);
    const angle=yaw+idle;
    look.set(0,0,0);
    let scale=1;
    if (!motion.matches && now-loadedAt<600) scale+=.12*(1-Math.min(1,(now-loadedAt)/600))**2;
    if(panel && !motion.matches){look.copy(blocks.get(opener.dataset.block).center).multiplyScalar(.25);scale=1.14;}
    if (zoom) {
      const t=Math.min(1,(now-zoom.start)/300);
      look.copy(blocks.get(zoom.control.dataset.block).center).multiplyScalar(.25*t*t);
      scale+=.14*t*t;
      if (t>=1) {
        const control=zoom.control;zoom=null;openDestination(control);
        if(!panel){scale=1;look.set(0,0,0);}
      }
    }
    camera.zoom=scale;camera.updateProjectionMatrix();
    camera.position.set(8*Math.sin(polar)*Math.sin(angle),8*Math.cos(polar),8*Math.sin(polar)*Math.cos(angle)).add(look);
    camera.lookAt(look);camera.updateMatrixWorld();
    const width=view.clientWidth,height=view.clientHeight;
    for (const [id,b] of blocks) {
      projected.copy(b.center).project(camera);
      const x=(projected.x+1)*width/2, y=(1-projected.y)*height/2;
      b.control.style.left=x+"px"; b.control.style.top=y+"px";
      if (selected===id) {
        b.edge.material.uniforms.progress.value=motion.matches ? 2 : Math.min(2,(now-highlightedAt)/300*1.15);
        tip.style.left=Math.max(0,Math.min(view.clientWidth-tip.offsetWidth,x+10))+"px";
        tip.style.top=Math.max(0,y-tip.offsetHeight-8)+"px";
      }
    }
    renderer.render(scene,camera);
    stage.dataset.frames=String(renderer.info.render.frame);
    if (asm || !motion.matches || zoom || Math.abs(wantedYaw-yaw)+Math.abs(wantedPolar-polar)>.001) schedule();
  }
  activate = control => {
    if (!ready || motion.matches || !visible) return openDestination(control);
    highlight(control.dataset.block);zoom={control,start:performance.now()};schedule();
  };
  canvas.addEventListener("pointerdown",e=>{
    const id=hit(e);
    dragging={x:e.clientX,y:e.clientY,yaw:wantedYaw,polar:wantedPolar,moved:false,id};
    lastUse=performance.now(); canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(!ready) return;
    if(!dragging){ if(e.pointerType!=="touch") highlight(panel ? opener.dataset.block : hit(e)||null);return;}
    const dx=e.clientX-dragging.x,dy=e.clientY-dragging.y;
    if(Math.hypot(dx,dy)>6) dragging.moved=true;
    if(dragging.moved){
      if(e.pointerType==="touch" && Math.abs(dy)>Math.abs(dx)) return;
      highlight(null);
      wantedYaw=dragging.yaw-dx*.009;
      wantedPolar=THREE.MathUtils.clamp(dragging.polar-dy*.006,.35,1.30);
      lastUse=performance.now();schedule();
    }
  });
  canvas.addEventListener("pointerup", e=>{
    if(!dragging) return;
    const tap=!dragging.moved && hit(e)===dragging.id && dragging.id;
    dragging=null;lastUse=performance.now();
    if(tap){const c=blocks.get(tap).control;highlight(tap);
      if(e.pointerType==="touch" && !motion.matches) setTimeout(()=>activate(c),250);else activate(c);}
  });
  canvas.addEventListener("pointercancel",()=>{dragging=null;});
  canvas.addEventListener("pointerleave",()=>{if(!dragging&&!zoom) highlight(panel ? opener.dataset.block:null);});
  resize();
  flight=window.startChipFlight?.({scene,renderer,canvas,view,homeCamera:camera,motion,onFinish(){
    flight=null;loadedAt=-1000;lastUse=performance.now();resize();schedule();
  }});
  schedule();
  window.addChipDepth?.(scene);
  performance.mark("chip-load-start");
  const onModel=gltf=>{
    try {
      scene.add(gltf.scene);gltf.scene.updateMatrixWorld(true);
      const repeated=new Map();
      gltf.scene.traverse(mesh=>{
        if(!mesh.isMesh) return;
        const id=mesh.userData.block;
        if(!id) {
          const list=repeated.get(mesh.geometry)||[];list.push(mesh);repeated.set(mesh.geometry,list);return;
        }
        const control=controls.find(c=>c.dataset.block===id);
        const bounds=new THREE.Box3().setFromObject(mesh);
        const center=bounds.getCenter(new THREE.Vector3());
        const a=bounds.min,b=bounds.max,y=b.y+.008;
        const coords=[[a.x,y,a.z],[a.x,y,b.z],[b.x,y,b.z],[b.x,y,a.z]].map(p=>new THREE.Vector3(...p));
        // A single bright coral segment follows the physical perimeter once on selection.
        coords.push(coords[0].clone());
        const distances=[0];
        for(let i=1;i<coords.length;i++) distances.push(distances[i-1]+coords[i].distanceTo(coords[i-1]));
        const perimeter=distances[distances.length-1];
        const stroke=new THREE.BufferGeometry().setFromPoints(coords);
        stroke.setAttribute("arc",new THREE.Float32BufferAttribute(distances.map(d=>d/perimeter),1));
        const edge=new THREE.Line(stroke,new THREE.ShaderMaterial({
          uniforms:{progress:{value:2}},transparent:true,depthTest:false,depthWrite:false,
          vertexShader:"attribute float arc; varying float distanceAlong; void main(){distanceAlong=arc;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
          fragmentShader:"uniform float progress; varying float distanceAlong; void main(){float head=1.0-smoothstep(0.0,0.12,abs(progress-distanceAlong));gl_FragColor=vec4(0.86,0.69,0.22,0.69+0.31*head);}"
        }));
        edge.visible=false;edge.renderOrder=10;scene.add(edge);
        mesh.material=mesh.material.clone();blocks.set(id,{mesh,edge,center,control});
      });
      if(blocks.size!==6 || controls.some(c=>!blocks.has(c.dataset.block))) throw Error("Invalid chip floorplan");
      if(!gltf.scene.userData.procedural) goldFinish(gltf.scene);
      if(!motion.matches){ try{ asm=buildParticles(gltf.scene); stage.dataset.particles=asm?String(asm.pts.geometry.attributes.position.count):"0"; if(asm){asm.started=0;loadedAt=-1000;} }catch(e){ console.warn("particles off",e); asm=null; } }
      for(const [geometry,meshes] of repeated) {
        if(meshes.length<2) continue;
        const batch=new THREE.InstancedMesh(geometry,meshes[0].material,meshes.length);
        meshes.forEach((m,i)=>{batch.setMatrixAt(i,m.matrixWorld);m.parent.remove(m);});
        scene.add(batch);
      }
      if(asm) hideSolid();
      ready=true;loadedAt=asm?-1000:performance.now();resize();stage.classList.add("chip-live");
      performance.measure("chip-glb-ready","chip-load-start");schedule();
    }catch(err){console.warn("Using the chip still.",err);fallback();}
  };
  if (window.buildPQChip) {
    // Procedural chip in the PQ-Attest explorer style (js/hero/chip-pq.js)
    setTimeout(()=>{ try { function studioEnv(){
      const es=new THREE.Scene(), sg=new THREE.SphereGeometry(50,48,24), cols=[], pa=sg.attributes.position;
      for(let i=0;i<pa.count;i++){const t=(pa.getY(i)/50+1)/2, v=0.06+0.9*Math.pow(t,1.6); cols.push(v,v*0.99,v*0.97);}
      sg.setAttribute("color",new THREE.Float32BufferAttribute(cols,3));
      es.add(new THREE.Mesh(sg,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide})));
      [[-16,14,8,.1,5,6,6],[-16,18,-8,.1,5,6,6],[15,12,-2,.2,8,12,2.5],[0,9,15,9,10,.1,5],[3,11,-13,5,4,.1,3],[0,22,0,8,.1,8,9]].forEach(p=>{
        const m=new THREE.Mesh(new THREE.BoxGeometry(p[3],p[4],p[5]),new THREE.MeshBasicMaterial({color:new THREE.Color(p[6],p[6],p[6])}));
        m.position.set(p[0],p[1],p[2]); es.add(m);});
      const pm=new THREE.PMREMGenerator(renderer); scene.environment=pm.fromScene(es,0.04).texture; pm.dispose();
    }
    studioEnv(); renderer.toneMappingExposure=1.2;
    const built=window.buildPQChip(THREE,{envMapIntensity:1}); built.root.userData.procedural=true; onModel({scene:built.root}); }
      catch(err){ console.warn("Procedural chip failed.",err); fallback(); } },0);
  } else {
    loader.load("assets/3d/chip.glb",onModel,undefined,error=>{
      console.warn("Unable to load the interactive chip.",String(error));
      fallback();
    });
  }
})();

