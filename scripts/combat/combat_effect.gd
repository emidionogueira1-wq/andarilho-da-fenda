extends Node3D
## Small, bounded combat cues; this module never builds character geometry.

var remaining: float = 0.3
var lifetime: float = 0.3
var pulse: bool = false
var material: StandardMaterial3D
var mesh_instance: MeshInstance3D

static func spawn(parent: Node3D, center: Vector3, radius: float, color: Color, seconds: float = 0.3, facing: Vector3 = Vector3.FORWARD, half_angle: float = PI) -> Node3D:
	var script := load("res://scripts/combat/combat_effect.gd")
	var effect: Node3D = script.new()
	effect.remaining = seconds
	effect.lifetime = seconds
	parent.add_child(effect)
	effect.global_position = center
	effect.build_arc(radius, color, facing, half_angle)
	return effect

func _ready() -> void:
	add_to_group("combat_effects")

static func beam(parent: Node3D, from: Vector3, to: Vector3, width: float, color: Color, seconds: float) -> Node3D:
	var script := load("res://scripts/combat/combat_effect.gd")
	var effect: Node3D = script.new()
	effect.remaining = seconds
	effect.lifetime = seconds
	parent.add_child(effect)
	effect.global_position = from
	effect.build_beam(to - from, width, color)
	return effect

func build_beam(offset: Vector3, width: float, color: Color) -> void:
	mesh_instance = MeshInstance3D.new()
	material = StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.cull_mode = BaseMaterial3D.CULL_DISABLED
	material.albedo_color = color
	material.emission_enabled = true
	material.emission = Color(color.r, color.g, color.b)
	var side := offset.normalized().cross(Vector3.UP) * width * 0.5
	var mesh := ImmediateMesh.new()
	mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLES, material)
	for vertex in [-side, side, offset + side, -side, offset + side, offset - side]:
		mesh.surface_add_vertex(vertex)
	mesh.surface_end()
	mesh_instance.material_override = material
	mesh_instance.mesh = mesh
	mesh_instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mesh_instance)

func build_arc(radius: float, color: Color, facing: Vector3, half_angle: float) -> void:
	mesh_instance = MeshInstance3D.new()
	var mesh := ImmediateMesh.new()
	material = StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.cull_mode = BaseMaterial3D.CULL_DISABLED
	material.albedo_color = color
	material.emission_enabled = true
	material.emission = Color(color.r, color.g, color.b)
	material.emission_energy_multiplier = 1.4
	mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLES, material)
	var steps := 40
	var yaw := atan2(-facing.x, -facing.z)
	var inner := radius * 0.82
	for i in range(steps):
		var a := yaw - half_angle + 2.0 * half_angle * float(i) / steps
		var b := yaw - half_angle + 2.0 * half_angle * float(i + 1) / steps
		var av := Vector3(-sin(a), 0.0, -cos(a))
		var bv := Vector3(-sin(b), 0.0, -cos(b))
		for vertex in [av * inner, av * radius, bv * radius, av * inner, bv * radius, bv * inner]:
			mesh.surface_add_vertex(vertex)
	mesh.surface_end()
	mesh_instance.material_override = material
	mesh_instance.mesh = mesh
	mesh_instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mesh_instance)

func _process(delta: float) -> void:
	remaining -= delta
	if remaining <= 0.0:
		queue_free()
		return
	if material:
		material.albedo_color.a = minf(0.82, remaining / maxf(lifetime * 0.25, 0.01))
	if pulse:
		scale = Vector3.ONE * (1.0 + sin(remaining * 18.0) * 0.035)
