import * as T from '../lib/three.js'

// Shallow depth of field for the close-up only. The city is distant enough
// to share a single circle of confusion. Flight uses the native depth buffer.
export function portrait(scene,renderer){
  const target=new T.WebGLRenderTarget(1,1)
  const mat=new T.ShaderMaterial({
    uniforms:{backdrop:{value:target.texture}},
    depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 st;
    void main(){
      st=uv;
      gl_Position=vec4(position.xy,1.,1.);
    }`,
    fragmentShader:`varying vec2 st;uniform sampler2D backdrop;
    void main(){
      vec2 dx=1.35/vec2(textureSize(backdrop,0));
      vec3 color=texture2D(backdrop,st).rgb;
      for(int i=0;i<12;i++){
        float phi=2.39996*float(i);
        vec2 p=vec2(sin(phi),cos(phi))*sqrt((float(i)+1.)/12.);
        color+=texture2D(backdrop,st+p*dx).rgb;
      }
      vec2 v=st-.5;
      color*= (1.-.68*dot(v,v))/13.;
      gl_FragColor=vec4(color,1.);
    }`
  })
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  screen.layers.set(2)
  screen.frustumCulled=false
  screen.renderOrder=-1
  scene.add(screen)
  return (cam,active)=>{
    screen.visible=active
    if(active){
      const w=Math.min(414,Math.round(430*cam.aspect))
      target.setSize(w,Math.round(w/cam.aspect))
      cam.layers.set(0)
      renderer.setRenderTarget(target)
      renderer.render(scene,cam)
      renderer.setRenderTarget(null)
      cam.layers.set(2)
    }else {
      cam.layers.set(0)
      cam.layers.enable(2)
    }
    renderer.render(scene,cam)
  }
}
