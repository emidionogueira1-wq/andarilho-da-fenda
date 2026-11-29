extends Node3D

const Rules = preload("res://scripts/combat/combat_rules.gd")
const Effect = preload("res://scripts/combat/combat_effect.gd")

var direction: Vector3 = Vector3.FORWARD
var speed: float = 22.0
var radius: float = 0.18
var lifetime: float = 0.8
var damage: float = 20.0
var target_group: String = "enemies"
var kind: String = "power"
var source_actor: Node3D
var pierces: int = 0
var ricochets: int = 0
var knockback: float = 2.0
var stun_duration: float = 0.0
var guard_break: bool = false
var statuses: Array = []
var color: Color = Color.CYAN
var visual_kind: String = "orb"
var hit_ids: Array[int] = []
var _finished: bool = false

func configure(data: Dictionary) -> void:
	for key in ["direction", "speed", "radius", "lifetime", "damage", "target_group", "kind", "source_actor", "pierces", "ricochets", "knockback", "stun_duration", "guard_break", "statuses", "color", "visual_kind"]:
		if data.has(key):
			set(key, data[key])
	direction = direction.normalized()

func _ready() -> void:
	add_to_group("combat_projectiles")
	var visual := MeshInstance3D.new()
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = color
	mat.emission_enabled = true
	mat.emission = color
	mat.emission_energy_multiplier = 1.8
	if visual_kind == "arrow":
		var arrow := PrismMesh.new()
		arrow.size = Vector3(0.13, 0.13, 0.8)
		visual.mesh = arrow
	elif visual_kind == "wave":
		var ring := TorusMesh.new()
		ring.inner_radius = radius * 0.65
		ring.outer_radius = radius
		visual.mesh = ring
		visual.rotation.x = PI * 0.5
	else:
		var orb := SphereMesh.new()
		orb.radius = radius
		orb.height = radius * 2.0
		orb.radial_segments = 10
		orb.rings = 5
		visual.mesh = orb
	visual.material_override = mat
	visual.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(visual)
	if absf(direction.dot(Vector3.UP)) < 0.99:
		look_at_from_position(position, position + direction, Vector3.UP)

func _physics_process(delta: float) -> void:
	advance(delta)

func advance(delta: float) -> void:
	if _finished or delta <= 0.0:
		return
	var step := minf(delta, lifetime)
	lifetime -= delta
	var origin := global_position
	var destination := origin + direction * speed * step
	var wall_t := Rules.wall_fraction(self, origin, destination, radius)
	var hits := Rules.swept_targets(self, origin, destination, radius, target_group, hit_ids)
	for entry in hits:
		if float(entry.fraction) > wall_t:
			break
		var target: Node3D = entry.target
		hit_ids.append(target.get_instance_id())
		global_position = origin.lerp(destination, float(entry.fraction))
		# Directional guards use the incoming path, including after a ricochet.
		var source_position := global_position - direction * 2.0
		Rules.deliver_hit(target, {
			"damage": damage, "source": source_actor if is_instance_valid(source_actor) else null,
			"source_position": source_position, "kind": kind, "knockback": direction * knockback,
			"stun": stun_duration, "guard_break": guard_break, "statuses": statuses
		})
		if pierces > 0:
			pierces -= 1
			continue
		if ricochets > 0 and _redirect(target):
			ricochets -= 1
			damage *= 0.75
			return
		_finish()
		return
	global_position = origin.lerp(destination, wall_t)
	if wall_t < 0.9999 or lifetime <= 0.0:
		_finish()

func _redirect(previous: Node3D) -> bool:
	var best: Node3D
	var best_distance := 9.0
	for target in get_tree().get_nodes_in_group(target_group):
		if not is_instance_valid(target) or not target is Node3D or target == previous or target.get("is_dead") == true:
			continue
		if hit_ids.has(target.get_instance_id()):
			continue
		var center := Rules.actor_center(target)
		var distance := global_position.distance_to(center)
		if distance < best_distance and Rules.line_of_sight(self, global_position, center):
			best = target
			best_distance = distance
	if best:
		direction = (Rules.actor_center(best) - global_position).normalized()
		return true
	return false

func _finish() -> void:
	if _finished:
		return
	_finished = true
	if get_parent() is Node3D:
		Effect.spawn(get_parent(), global_position, radius * 2.0, color, 0.12)
	queue_free()
