// Grass tips and their undergrowth draw from the same patches of dry and
// lush grass. Both sample the repeating turbulence map in world metres.
export const pasture=`
  vec2 pastureAt(vec2 p){
    vec2 q=mat2(.8,-.6,.6,.8)*p;
    float field=textureLod(vapor,p*.01375,0.).r;
    float tuft=textureLod(vapor,q*.073333+.38,0.).r;
    float damp=smoothstep(.24,.78,field*.68+tuft*.32);
    return vec2(damp,tuft);
  }`

export const turfShader=pasture+`
  uniform sampler2D turf;
  vec3 sward(vec2 p,float meadow,float d) {
    vec2 patchwork=pastureAt(p);
    float dry=1.-patchwork.x;
    vec3 cool=mix(vec3(.212,.361,.17),vec3(.164,.334,.159),meadow);
    vec3 warm=mix(vec3(.417,.535,.233),vec3(.438,.50,.207),meadow);
    vec3 bed=mix(cool,warm,dry);
    float flecks=noise(p*1.32+.137);
    bed*=(.83+.24*patchwork.y+.16*flecks)*(1.-.144*front.w);
    if(d<94.){
      vec2 q=mat2(.8,.6,-.6,.8)*p;
      vec3 first=texture2D(turf,p*.71375).rgb;
      vec3 second=texture2D(turf,q*.289583+.23).rgb;
      float fibres=dot(mix(first,second,.39),vec3(.47,.53,0.))-.389;
      float seams=texture2D(turf,q*.0875).g-.425;
      float cut=noise(p*6.4);
      // A lower, darker thatch under the blades. The same flecks must
      // still read at low flight altitude after the fine tips thin out.
      bed+=vec3(.438,.476,.23)*(fibres+.37*seams+.167*(cut-.5))*(1.-smoothstep(23.,94.,d));
      bed*=.87+.13*smoothstep(.59,5.4,d);
    }
    return max(bed,vec3(.039,.078,.028));
  }
`
