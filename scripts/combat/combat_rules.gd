extends RefCounted
## Shared hit geometry. World is layer 1, player layer 2, enemies layer 3.
## Actor sweeps use capsules, so fast arrows cannot tunnel through their targets.

const WORLD_MASK := 1
const PLAYER_LAYER := 2
const ENEMY_LAYER := 4

static func flat_direction(from: Vector3, to: Vector3) -> Vector3:
	var result := to - from
	result.y = 0.0
	return result.normalized()

static func line_of_sight(actor: Node3D, from: Vector3, to: Vector3) -> bool:
	if not actor.is_inside_tree() or from.is_equal_approx(to):
		return true
	var query := PhysicsRayQueryParameters3D.create(from, to, WORLD_MASK)
	query.collide_with_areas = false
	if actor is CollisionObject3D:
		query.exclude = [actor.get_rid()]
	return actor.get_world_3d().direct_space_state.intersect_ray(query).is_empty()

static func wall_fraction(actor: Node3D, from: Vector3, to: Vector3, radius: float) -> float:
	if not actor.is_inside_tree() or from.is_equal_approx(to):
		return 1.0
	var sphere := SphereShape3D.new()
	sphere.radius = maxf(radius, 0.03)
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = sphere
	query.transform = Transform3D(Basis.IDENTITY, from)
	query.motion = to - from
	query.collision_mask = WORLD_MASK
	query.collide_with_areas = false
	var space := actor.get_world_3d().direct_space_state
	# cast_motion intentionally ignores initial overlaps, which must be tested too.
	if not space.intersect_shape(query, 1).is_empty():
		return 0.0
	var result := space.cast_motion(query)
	return float(result[0]) if result.size() >= 2 else 1.0

static func actor_center(actor: Node3D) -> Vector3:
	var height: float = float(actor.get("combat_height")) if actor.get("combat_height") != null else 1.8
	return actor.global_position + Vector3.UP * height * 0.5

static func capsule_hit_fraction(from: Vector3, to: Vector3, feet: Vector3, radius: float, height: float) -> float:
	var motion := to - from
	var low := feet + Vector3.UP * minf(radius, height * 0.5)
	var high := feet + Vector3.UP * maxf(height - radius, height * 0.5)
	var nearest := Vector3(feet.x, clampf(from.y, low.y, high.y), feet.z)
	if from.distance_squared_to(nearest) <= radius * radius:
		return 0.0
	var result := 2.0
	var offset := from - feet
	var a := motion.x * motion.x + motion.z * motion.z
	var b := 2.0 * (offset.x * motion.x + offset.z * motion.z)
	var c := offset.x * offset.x + offset.z * offset.z - radius * radius
	if a > 0.000001:
		var discriminant := b * b - 4.0 * a * c
		if discriminant >= 0.0:
			var t := (-b - sqrt(discriminant)) / (2.0 * a)
			var y := from.y + motion.y * t
			if t >= 0.0 and t <= 1.0 and y >= low.y and y <= high.y:
				result = t
	for center in [low, high]:
		var o: Vector3 = from - center
		var aa := motion.length_squared()
		if aa < 0.000001:
			continue
		var bb := 2.0 * o.dot(motion)
		var cc := o.length_squared() - radius * radius
		var dd := bb * bb - 4.0 * aa * cc
		if dd >= 0.0:
			var t := (-bb - sqrt(dd)) / (2.0 * aa)
			if t >= 0.0 and t <= 1.0:
				result = minf(result, t)
	return result

static func swept_targets(actor: Node3D, from: Vector3, to: Vector3, radius: float, group: String, excluded: Array[int]) -> Array[Dictionary]:
	var hits: Array[Dictionary] = []
	for target in actor.get_tree().get_nodes_in_group(group):
		if not is_instance_valid(target) or not target is Node3D or target.is_queued_for_deletion():
			continue
		if excluded.has(target.get_instance_id()) or target.get("is_dead") == true:
			continue
		var target_radius: float = float(target.get("combat_radius")) if target.get("combat_radius") != null else 0.45
		var target_height: float = float(target.get("combat_height")) if target.get("combat_height") != null else 1.8
		# Inflate the capsule, preserving its two original cap centres.
		var t := capsule_hit_fraction(from, to, target.global_position - Vector3.UP * radius, target_radius + radius, target_height + radius * 2.0)
		if t <= 1.0:
			hits.append({"target": target, "fraction": t})
	hits.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.fraction) < float(b.fraction))
	return hits

static func can_melee(source: Node3D, target: Node3D, facing: Vector3, reach: float, half_angle: float, height_tolerance: float = 1.7) -> bool:
	if target.get("is_dead") == true or target.is_queued_for_deletion():
		return false
	var offset := target.global_position - source.global_position
	if absf(offset.y) > height_tolerance:
		return false
	offset.y = 0.0
	var target_radius: float = float(target.get("combat_radius")) if target.get("combat_radius") != null else 0.45
	if offset.length() > reach + target_radius:
		return false
	if offset.length() > 0.05 and facing.dot(offset.normalized()) < cos(half_angle):
		return false
	return line_of_sight(source, actor_center(source), actor_center(target))

static func deliver_hit(target: Node, hit: Dictionary) -> float:
	if not is_instance_valid(target) or target.is_queued_for_deletion():
		return 0.0
	if target.has_method("take_combat_hit"):
		return float(target.take_combat_hit(hit))
	if target.has_method("take_damage"):
		target.take_damage(float(hit.get("damage", 0.0)), hit.get("source_position", Vector3.INF), str(hit.get("kind", "normal")))
	return 0.0
