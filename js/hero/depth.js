// The optical foreground belongs to the same camera as the die. These traces
// live beyond the package edges and never participate in block picking.
window.addChipDepth = function(scene) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  g.filter = "blur(5px)";
  for (let i = 0; i < 3; i++) {
    const y = 42 + i * 13;
    const sheen = g.createLinearGradient(0, 0, 256, 0);
    sheen.addColorStop(0, "rgba(119,119,119,0)");
    sheen.addColorStop(.37, "rgba(142,142,142,.65)");
    sheen.addColorStop(.76, "rgba(107,107,107,.6)");
    sheen.addColorStop(1, "rgba(68,68,68,0)");
    g.strokeStyle = sheen;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, y + 22); g.lineTo(89, y + 22);
    g.lineTo(128, y - 15); g.lineTo(256, y - 15); g.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.encoding = THREE.sRGBEncoding;
  for (const [x,y,z,angle] of [[-3.05,.66,.32,-.22],[3.18,.48,-.73,.48]]) {
    const mat = new THREE.SpriteMaterial({map,transparent:true,opacity:.27,depthWrite:false,rotation:angle,toneMapped:false});
    const trace = new THREE.Sprite(mat);
    trace.name = "Peripheral out-of-focus routing";
    trace.position.set(x,y,z); trace.scale.set(1.34,.67,1);
    scene.add(trace);
  }
};
