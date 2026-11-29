shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

uniform vec3 base_color : source_color = vec3(0.85, 0.88, 0.92);
uniform sampler2D main_texture : source_color, filter_linear_mipmap, hint_default_white;
uniform vec3 shadow_color : source_color = vec3(0.11, 0.29, 0.4);
uniform float shadow_threshold : hint_range(0.0, 1.0) = 0.45;
uniform float shadow_softness : hint_range(0.0, 1.0) = 0.08;

uniform vec3 rim_color : source_color = vec3(1.0, 0.95, 0.7);
uniform float rim_threshold : hint_range(0.0, 1.0) = 0.42;
uniform float rim_softness : hint_range(0.0, 1.0) = 0.12;
uniform float rim_strength : hint_range(0.0, 3.0) = 1.1;

void fragment() {
vec4 tex = texture(main_texture, UV);
ALBEDO = base_color * tex.rgb;
ROUGHNESS = 0.75;
}

void light() {
float dot_nl = dot(NORMAL, LIGHT);
float light_intensity = smoothstep(shadow_threshold - shadow_softness, shadow_threshold + shadow_softness, dot_nl);

vec3 diff = mix(shadow_color, vec3(1.0), light_intensity);

float dot_nv = 1.0 - max(dot(NORMAL, VIEW), 0.0);
float rim_intensity = smoothstep(rim_threshold - rim_softness, rim_threshold + rim_softness, dot_nv);
rim_intensity *= smoothstep(-0.15, 0.25, dot_nl);

DIFFUSE_LIGHT += LIGHT_COLOR * ATTENUATION * (diff + rim_intensity * rim_color * rim_strength);
}
