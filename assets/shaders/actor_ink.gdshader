shader_type spatial;
render_mode cull_front, unshaded, shadows_disabled;
uniform float outline_width = 0.0055;
uniform vec3 ink : source_color = vec3(0.018,0.031,0.048);
void vertex() { VERTEX += NORMAL * outline_width; }
void fragment() { ALBEDO = ink; }
