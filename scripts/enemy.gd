extends CharacterBody3D
## All attacks have explicit wind-up, impact and recovery states.
signal died(enemy_node)
signal phase_changed(phase: int)

const Rules = preload("res://scripts/combat/combat_rules.gd")
const Projectile = preload("res://scripts/combat/combat_projectile.gd")
const Effect = preload("res://scripts/combat/combat_effect.gd")
const VISUAL_PATH := "res://scripts/visuals/actor_visual.gd"

var max_hp: float = 50.0
var hp: float = 50.0
var speed: float = 3.8
var attack_damage: float = 10.0
var is_boss: bool = false
var is_architect: bool = false
var is_dead: bool = false
var is_elite: bool = false
var archetype: String = "sentinel"
var biome: int = 0
var corruption: int = 0
var phase: int = 1
var state: String = "idle"
var combat_radius: float = 0.46
var combat_height: float = 1.85
var attack_cooldown: float = 0.4
var base_color := Color(0.8, 0.24, 0.3)
var gravity: float = float(ProjectSettings.get_setting("physics/3d/default_gravity", 9.8)) * 1.65
var shield: float = 70.0
var visuals: Node3D
var hp_bar_mesh: MeshInstance3D
var statuses: Dictionary = {}
var _state_timer: float = 0.0
var _attack_direction := Vector3.FORWARD
var _aim_position := Vector3.ZERO
var _attack_pattern: String = "melee"
var _attack_index: int = 0
var _attack_connected: bool = false
var _knockback := Vector3.ZERO
var _telegraph: Node3D
var _extra_telegraphs: Array[Node3D] = []
var _meteors: Array[Dictionary] = []
var _target: Node3D
var _configured: bool = false

func setup(boss: bool, elite: bool = false, architect: bool = false) -> void:
	is_elite = elite
	setup_archetype("architect" if architect else ("guardian" if boss else ("veteran" if elite else "sentinel")))

func setup_archetype(id: String = "sentinel", biome_index: int = 0, corruption_level: int = 0) -> void:
	archetype = id if id in ["sentinel", "archer", "veteran", "guardian", "architect"] else "sentinel"
	biome = clampi(biome_index, 0, 3)
	corruption = clampi(corruption_level, 0, 10)
	is_boss = archetype in ["guardian", "architect"]
	is_architect = archetype == "architect"
	phase = 1
	match archetype:
		"archer":
			max_hp = 48.0; speed = 3.25; attack_damage = 11.0
			base_color = Color(0.55, 0.30, 0.75)
		"veteran":
			max_hp = 105.0; speed = 2.65; attack_damage = 17.0
			base_color = Color(0.65, 0.49, 0.32)
		"guardian":
			max_hp = 360.0; speed = 3.2; attack_damage = 22.0
			base_color = Color(0.65, 0.20, 0.9)
		"architect":
			max_hp = 280.0; speed = 3.0; attack_damage = 18.0
			base_color = Color(0.2, 0.7, 0.95)
		_:
			max_hp = 62.0; speed = 3.6; attack_damage = 10.0
			base_color = Color(0.68, 0.24, 0.3)
	max_hp *= 1.0 + biome * 0.23 + corruption * 0.12
	attack_damage *= 1.0 + biome * 0.13 + corruption * 0.09
	if is_elite and not is_boss:
		max_hp *= 1.15
	combat_radius = 0.8 if is_boss else 0.46
	combat_height = 2.85 if is_boss else 1.85
	hp = max_hp
	is_dead = false
	_configured = true
	if is_node_ready():
		_refresh_visuals()
		_update_health_bar()

func _ready() -> void:
	if not _configured:
		setup_archetype(archetype)
	add_to_group("enemies")
	collision_layer = Rules.ENEMY_LAYER
	collision_mask = Rules.WORLD_MASK | Rules.PLAYER_LAYER | Rules.ENEMY_LAYER
	var collider := CollisionShape3D.new()
	var shape := CapsuleShape3D.new()
	shape.radius = combat_radius
	shape.height = combat_height
	collider.shape = shape
	collider.position.y = combat_height * 0.5
	add_child(collider)
	# Invisible physics capsules are independent of the imported character rig.
	if has_node("Visuals"):
		visuals = get_node("Visuals") as Node3D
	elif ResourceLoader.exists(VISUAL_PATH):
		var visual_script := load(VISUAL_PATH)
		set_visuals(visual_script.new())
	_create_health_bar()
	_refresh_visuals()

func set_visuals(node: Node3D) -> void:
	if visuals and visuals != node:
		visuals.queue_free()
	visuals = node
	if visuals.get_parent() == null:
		visuals.name = "Visuals"
		_refresh_visuals()
		add_child(visuals)
	else:
		_refresh_visuals()

func _refresh_visuals() -> void:
	if visuals:
		# ActorVisual owns archetype proportions; colliders use combat_height.
		visuals.scale = Vector3.ONE
		var signature := archetype + str(biome)
		if visuals.has_method("set_archetype") and str(visuals.get_meta("combat_archetype", "")) != signature:
			visuals.set_meta("combat_archetype", signature)
			visuals.set_archetype(archetype, biome)

func _create_health_bar() -> void:
	hp_bar_mesh = MeshInstance3D.new()
	hp_bar_mesh.name = "HealthBar"
	var mesh := BoxMesh.new()
	mesh.size = Vector3(2.0 if is_boss else 0.9, 0.08, 0.06)
	hp_bar_mesh.mesh = mesh
	var material := StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.albedo_color = Color(0.9, 0.24, 0.3)
	hp_bar_mesh.material_override = material
	hp_bar_mesh.position.y = combat_height + 0.25
	hp_bar_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(hp_bar_mesh)

func _update_health_bar() -> void:
	if hp_bar_mesh:
		hp_bar_mesh.scale.x = maxf(0.001, hp / max_hp)
		hp_bar_mesh.visible = not is_dead and hp < max_hp

func _physics_process(delta: float) -> void:
	if is_dead:
		return
	_update_statuses(delta)
	if is_dead:
		return
	_update_meteors(delta)
	attack_cooldown = maxf(0.0, attack_cooldown - delta)
	_state_timer = maxf(0.0, _state_timer - delta)
	if not is_on_floor():
		velocity.y -= gravity * delta
	_target = get_tree().get_first_node_in_group("player") as Node3D
	if not is_instance_valid(_target) or _target.get("is_dead") == true:
		velocity.x = 0.0
		velocity.z = 0.0
		move_and_slide()
		return
	if is_boss and hp <= max_hp * 0.5 and phase == 1:
		phase = 2
		phase_changed.emit(phase)
		_visual_action("fury")
		Effect.spawn(get_parent(), global_position + Vector3.UP * 0.08, 3.0, base_color, 0.6)
	_knockback = _knockback.move_toward(Vector3.ZERO, delta * 12.0)
	var move_direction := Vector3.ZERO
	if state == "stunned":
		if _state_timer <= 0.0:
			state = "recovery"
			_state_timer = 0.2
	elif state == "windup":
		if _state_timer <= 0.0:
			_execute_attack()
	elif state == "attack":
		if _attack_pattern == "charge":
			move_direction = _attack_direction * 3.8
			_try_melee_hit(2.6, 0.65)
		if _state_timer <= 0.0:
			state = "recovery"
			_state_timer = _recovery_duration()
	elif state == "recovery":
		if _state_timer <= 0.0:
			state = "chase"
	elif state == "idle" or state == "chase":
		move_direction = _think(delta)
	var slow := 1.0
	if statuses.has("slow"):
		slow = 1.0 - float(statuses.slow.potency)
	var phase_speed := 1.18 if phase == 2 else 1.0
	velocity.x = move_direction.x * speed * slow * phase_speed + _knockback.x
	velocity.z = move_direction.z * speed * slow * phase_speed + _knockback.z
	move_and_slide()
	if visuals and visuals.has_method("set_locomotion"):
		visuals.set_locomotion(Vector2(velocity.x, velocity.z).length(), is_on_floor())

func _think(delta: float) -> Vector3:
	var offset := _target.global_position - global_position
	var height_difference := absf(offset.y)
	offset.y = 0.0
	var distance := offset.length()
	if distance > 25.0:
		state = "idle"
		return Vector3.ZERO
	state = "chase"
	var direction := offset.normalized()
	if direction.length_squared() > 0.1:
		rotation.y = lerp_angle(rotation.y, atan2(-direction.x, -direction.z), minf(1.0, delta * 6.0))
	var line_clear := Rules.line_of_sight(self, Rules.actor_center(self), Rules.actor_center(_target))
	var desired_range := 2.25
	if archetype == "veteran":
		desired_range = 3.8
	elif is_boss:
		desired_range = 3.3
	if archetype == "archer":
		if attack_cooldown <= 0.0 and distance <= 17.0 and line_clear:
			_begin_attack("arrow")
			return Vector3.ZERO
		if distance < 5.0 and _safe_ground(-direction):
			return _steer(-direction)
		return _steer(direction) if distance > 9.0 or not line_clear else Vector3.ZERO
	if is_architect and attack_cooldown <= 0.0 and distance < 16.0 and line_clear:
		_begin_attack("beam")
		return Vector3.ZERO
	if archetype == "guardian" and phase == 2 and _attack_index % 3 == 2 and attack_cooldown <= 0.0 and distance < 15.0:
		_begin_attack("meteors")
		return Vector3.ZERO
	if attack_cooldown <= 0.0 and distance <= desired_range and height_difference < 1.7 and line_clear:
		_begin_attack("charge" if archetype == "veteran" else "melee")
		return Vector3.ZERO
	if distance > desired_range * 0.74:
		return _steer(direction)
	return Vector3.ZERO

func _steer(direction: Vector3) -> Vector3:
	var from := global_position + Vector3.UP * 0.7
	var query := PhysicsRayQueryParameters3D.create(from, from + direction * 1.1, Rules.WORLD_MASK)
	var wall := get_world_3d().direct_space_state.intersect_ray(query)
	if wall.is_empty():
		return direction
	var normal: Vector3 = wall.normal
	var tangent := direction.slide(normal).normalized()
	if tangent.length_squared() < 0.1:
		tangent = normal.cross(Vector3.UP).normalized()
		if get_instance_id() % 2 == 0:
			tangent = -tangent
	return tangent

func _safe_ground(direction: Vector3) -> bool:
	var point := global_position + direction * 1.1 + Vector3.UP * 0.5
	var query := PhysicsRayQueryParameters3D.create(point, point - Vector3.UP * 1.5, Rules.WORLD_MASK)
	return not get_world_3d().direct_space_state.intersect_ray(query).is_empty()

func _begin_attack(pattern: String) -> void:
	if is_dead or not is_instance_valid(_target):
		return
	state = "windup"
	_attack_pattern = pattern
	_attack_direction = Rules.flat_direction(global_position, _target.global_position)
	_aim_position = Rules.actor_center(_target)
	_attack_connected = false
	_attack_index += 1
	var duration := 0.46
	var reach := 2.3
	var half_angle := 0.9
	match pattern:
		"arrow":
			duration = 0.68; reach = 1.0; half_angle = 0.55
		"charge":
			duration = 0.88; reach = 4.0; half_angle = 0.48
		"beam":
			duration = 1.05; reach = 15.0; half_angle = 0.055
		"meteors":
			duration = 0.75; reach = 2.0; half_angle = PI
		_:
			if is_boss:
				duration = 0.78; reach = 3.4; half_angle = 1.15
	if phase == 2:
		duration *= 0.83
	_state_timer = duration
	_clear_telegraph()
	var point := global_position + Vector3.UP * 0.06
	if pattern == "beam":
		_telegraph = Effect.beam(get_parent(), point, point + _attack_direction * reach, 0.7, Color(1.0, 0.25, 0.22, 0.8), duration + 0.15)
		if phase == 2:
			for angle in [-0.35, 0.35]:
				_extra_telegraphs.append(Effect.beam(get_parent(), point, point + _attack_direction.rotated(Vector3.UP, angle) * reach, 0.7, Color(1.0, 0.25, 0.22, 0.8), duration + 0.15))
	else:
		_telegraph = Effect.spawn(get_parent(), point, reach, Color(1.0, 0.25, 0.22, 0.8), duration + 0.15, _attack_direction, half_angle)
	_telegraph.pulse = true
	_visual_action("windup")

func _execute_attack() -> void:
	_clear_telegraph()
	_visual_action("power" if _attack_pattern in ["beam", "meteors"] else "attack_1")
	state = "attack"
	_state_timer = 0.18
	attack_cooldown = 1.0
	match _attack_pattern:
		"arrow":
			_shoot((_aim_position - Rules.actor_center(self)).normalized(), attack_damage, 19.0, 1.35)
		"charge":
			_state_timer = 0.32
			_try_melee_hit(2.6, 0.65)
		"beam":
			_fire_beam(_attack_direction)
			if phase == 2:
				_fire_beam(_attack_direction.rotated(Vector3.UP, 0.35))
				_fire_beam(_attack_direction.rotated(Vector3.UP, -0.35))
		"meteors":
			_queue_meteors()
		_:
			_try_melee_hit(3.35 if is_boss else 2.3, 1.2 if is_boss else 0.95)
			if archetype == "guardian" and phase == 2 and state == "attack" and not is_dead:
				_shoot(_attack_direction, attack_damage * 0.7, 11.0, 0.85, 0.38)

func _try_melee_hit(reach: float, half_angle: float) -> void:
	if _attack_connected or not is_instance_valid(_target):
		return
	if Rules.can_melee(self, _target, _attack_direction, reach, half_angle, 1.7):
		_attack_connected = true
		Rules.deliver_hit(_target, {"damage": attack_damage, "source": self, "source_position": global_position, "kind": "boss" if is_boss and not is_architect else "normal"})

func _shoot(direction: Vector3, damage: float, projectile_speed: float, life: float, radius: float = 0.15) -> void:
	var projectile := Projectile.new()
	projectile.configure({"direction": direction, "damage": damage, "speed": projectile_speed, "lifetime": life, "radius": radius, "source_actor": self, "target_group": "player", "kind": "boss" if is_boss and not is_architect else "normal", "color": base_color, "visual_kind": "arrow" if archetype == "archer" else "wave"})
	get_parent().add_child(projectile)
	projectile.global_position = Rules.actor_center(self)

func _fire_beam(direction: Vector3) -> void:
	var start := global_position + Vector3.UP * 0.95
	var end := start + direction * 15.0
	var stop := Rules.wall_fraction(self, start, end, 0.25)
	var hits := Rules.swept_targets(self, start, end, 0.3, "player", [])
	for hit in hits:
		if float(hit.fraction) <= stop:
			Rules.deliver_hit(hit.target, {"damage": attack_damage * 1.25, "source": self, "source_position": global_position, "kind": "normal"})
	var floor_start := global_position + Vector3.UP * 0.12
	Effect.beam(get_parent(), floor_start, floor_start + direction * 15.0 * stop, 0.6, Color(0.3, 0.85, 1.0), 0.22)

func _queue_meteors() -> void:
	var point := _target.global_position
	for offset in [Vector3.ZERO, Vector3(2.6, 0.0, 1.5), Vector3(-2.6, 0.0, -1.5)]:
		var center: Vector3 = point + offset
		var warning := Effect.spawn(get_parent(), center + Vector3.UP * 0.08, 2.0, Color(0.95, 0.25, 0.65), 0.95)
		warning.pulse = true
		_meteors.append({"center": center, "timer": 0.95, "warning": warning})

func _update_meteors(delta: float) -> void:
	for i in range(_meteors.size() - 1, -1, -1):
		var meteor := _meteors[i]
		meteor.timer = float(meteor.timer) - delta
		if float(meteor.timer) > 0.0:
			continue
		var center: Vector3 = meteor.center
		for player in get_tree().get_nodes_in_group("player"):
			var difference: Vector3 = player.global_position - center
			if absf(difference.y) < 1.8 and Vector2(difference.x, difference.z).length() < 2.0:
				Rules.deliver_hit(player, {"damage": attack_damage * 1.2, "source": self, "source_position": global_position, "kind": "boss"})
		Effect.spawn(get_parent(), center + Vector3.UP * 0.12, 2.0, Color(0.9, 0.4, 0.9), 0.28)
		_meteors.remove_at(i)

func _recovery_duration() -> float:
	var duration := 0.64
	if archetype == "veteran":
		duration = 1.0
	elif archetype == "archer":
		duration = 0.8
	elif is_boss:
		duration = 0.95
	return duration * (0.74 if phase == 2 else 1.0)

func take_damage(amount: float, source_position: Vector3 = Vector3.INF, kind: String = "normal") -> void:
	take_combat_hit({"damage": amount, "source_position": source_position, "kind": kind})

func take_combat_hit(hit: Dictionary) -> float:
	if is_dead:
		return 0.0
	var damage := maxf(0.0, float(hit.get("damage", 0.0)))
	var source_position: Vector3 = hit.get("source_position", Vector3.INF)
	var kind := str(hit.get("kind", "normal"))
	var source: Variant = hit.get("source")
	var frontal := source_position.is_finite() and Vector3.FORWARD.rotated(Vector3.UP, rotation.y).dot(Rules.flat_direction(global_position, source_position)) >= 0.2
	var shield_up := archetype == "veteran" and shield > 0.0 and state in ["idle", "chase"] and frontal and kind not in ["bleed", "curse"]
	var guard_break := bool(hit.get("guard_break", false))
	if shield_up and not guard_break:
		shield -= damage * 1.5
		damage *= 0.18
		_visual_action("block")
		if shield <= 0.0:
			stun(1.3)
	elif guard_break and archetype == "veteran":
		shield = 0.0
		stun(0.85)
	var previous := hp
	hp = maxf(0.0, hp - damage)
	var actual := previous - hp
	if actual <= 0.0:
		return 0.0
	if is_instance_valid(source) and source.has_method("on_damage_dealt"):
		source.on_damage_dealt(actual, self, kind)
	if not shield_up or guard_break:
		var push: Vector3 = hit.get("knockback", Vector3.ZERO)
		_knockback += push * (0.3 if is_boss else 1.0)
		var stun_time := float(hit.get("stun", 0.0))
		if stun_time > 0.08:
			stun(stun_time)
		for status in hit.get("statuses", []):
			apply_status(str(status.get("id", "")), float(status.get("duration", 0.0)), float(status.get("potency", 1.0)), source)
	_visual_action("hit")
	_update_health_bar()
	if hp <= 0.0:
		_die()
	return actual

func stun(duration: float) -> void:
	if is_dead:
		return
	if is_boss:
		duration *= 0.35
	if duration <= 0.04:
		return
	var previous_stun := _state_timer if state == "stunned" else 0.0
	state = "stunned"
	_state_timer = maxf(previous_stun, duration)
	_clear_telegraph()
	_visual_action("hit")

func apply_status(id: String, duration: float, potency: float = 1.0, source: Variant = null) -> void:
	if is_dead or id not in ["bleed", "curse", "slow"] or duration <= 0.0:
		return
	if id == "slow":
		potency = clampf(potency, 0.05, 0.65)
	if statuses.has(id):
		statuses[id].remaining = maxf(float(statuses[id].remaining), duration)
		statuses[id].potency = maxf(float(statuses[id].potency), potency)
	else:
		statuses[id] = {"remaining": duration, "potency": potency, "tick": 0.5, "source": weakref(source) if is_instance_valid(source) else null}

func _update_statuses(delta: float) -> void:
	for id in statuses.keys():
		if is_dead:
			return
		var status: Dictionary = statuses[id]
		var effective_delta := minf(delta, float(status.remaining))
		status.remaining = float(status.remaining) - delta
		if id in ["bleed", "curse"]:
			status.tick = float(status.tick) - effective_delta
			while float(status.tick) <= 0.0 and not is_dead:
				status.tick = float(status.tick) + 0.5
				var source: Node = status.source.get_ref() if status.source is WeakRef else null
				take_combat_hit({"damage": float(status.potency) * 0.5, "kind": id, "source": source})
		if float(status.remaining) <= 0.0:
			statuses.erase(id)
	if archetype == "veteran" and state == "chase":
		shield = minf(70.0, shield + delta * 10.0)

func _die() -> void:
	if is_dead:
		return
	is_dead = true
	state = "dead"
	collision_layer = 0
	collision_mask = 0
	_clear_telegraph()
	for meteor in _meteors:
		if is_instance_valid(meteor.warning):
			meteor.warning.queue_free()
	_meteors.clear()
	if statuses.has("curse"):
		var curse: Dictionary = statuses.curse
		var source: Node = curse.source.get_ref() if curse.source is WeakRef else null
		for enemy in get_tree().get_nodes_in_group("enemies"):
			if enemy == self or enemy.get("is_dead") == true:
				continue
			if global_position.distance_to(enemy.global_position) < 4.0 and Rules.line_of_sight(self, Rules.actor_center(self), Rules.actor_center(enemy)):
				enemy.apply_status("curse", minf(3.0, float(curse.remaining)), float(curse.potency) * 0.7, source)
	_update_health_bar()
	_visual_action("death")
	died.emit(self)
	# Keep the imported death animation briefly; no further attacks or hit signals.
	set_physics_process(false)
	var tween := create_tween()
	tween.tween_interval(0.65)
	tween.tween_callback(queue_free)

func _clear_telegraph() -> void:
	if is_instance_valid(_telegraph):
		_telegraph.queue_free()
		_telegraph = null
	for cue in _extra_telegraphs:
		if is_instance_valid(cue):
			cue.queue_free()
	_extra_telegraphs.clear()

func _visual_action(action: String) -> void:
	if visuals and visuals.has_method("play_action"):
		visuals.play_action(action)

func _exit_tree() -> void:
	_clear_telegraph()
	for meteor in _meteors:
		if is_instance_valid(meteor.warning):
			meteor.warning.queue_free()

