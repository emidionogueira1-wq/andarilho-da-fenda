shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;
uniform vec4 base_color : source_color = vec4(0.15,0.2,0.25,1.0);
uniform vec3 shadow_color : source_color = vec3(0.106,0.286,0.396);
uniform vec3 emission_color : source_color = vec3(0.0);
uniform float emission_strength = 0.0;
void fragment() {
 ALBEDO = base_color.rgb;
 ROUGHNESS = 0.92;
 METALLIC = 0.08;
 EMISSION = emission_color * emission_strength;
}
void light() {
 float n = dot(NORMAL,LIGHT);
 float band = mix(0.30,0.72,smoothstep(0.08,0.12,n));
 band = mix(band,1.0,smoothstep(0.68,0.72,n));
 vec3 tint = mix(shadow_color,vec3(1.0),band);
 DIFFUSE_LIGHT += ALBEDO * tint * LIGHT_COLOR * ATTENUATION;
}
