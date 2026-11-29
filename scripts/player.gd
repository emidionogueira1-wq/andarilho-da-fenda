extends CharacterBody3D
## The Visuals child is interchangeable; gameplay never depends on its meshes.
signal hp_changed(current: float, maximum: float)
signal player_died
signal shadow_toggled(active: bool)
signal artifact_obtained
signal combat_state_changed(stats: Dictionary)
signal combat_event(message: String, color: Color)

const Rules = preload("res://scripts/combat/combat_rules.gd")
const Projectile = preload("res://scripts/combat/combat_projectile.gd")
const Effect = preload("res://scripts/combat/combat_effect.gd")
const CLASS_DEFAULTS := {
	"Guerreiro": {"hp": 110.0, "damage": 26.0, "power": 38.0, "speed_mult": 1.0},
	"Tanque": {"hp": 175.0, "damage": 22.0, "power": 40.0, "speed_mult": 0.85},
	"Arqueiro": {"hp": 90.0, "damage": 22.0, "power": 34.0, "speed_mult": 1.18},
	"Mago": {"hp": 85.0, "damage": 18.0, "power": 46.0, "speed_mult": 0.96},
	"Bruxo": {"hp": 95.0, "damage": 20.0, "power": 42.0, "speed_mult": 0.98},
	"Demônio": {"hp": 130.0, "damage": 32.0, "power": 50.0, "speed_mult": 1.10}
}
const BLESSINGS := ["explosive_dash", "ricochet", "parry_lightning", "shadow_bleed", "lifesteal", "double_cast", "vigor", "fury_flow", "fleetfoot", "arcane_reach", "shield_echo", "frost_bite"]

@export var speed: float = 7.8
@export var jump_velocity: float = 6.5
@export var acceleration: float = 28.0
@export var rotation_speed: float = 16.0
@export var dash_speed: float = 18.0
@export var dash_duration: float = 0.16
@export var dash_cooldown: float = 0.65
var combat_radius: float = 0.4
var combat_height: float = 1.8
var max_hp: float = 110.0
var hp: float = 110.0
var attack_damage: float = 26.0
var power_damage: float = 38.0
var active_class: String = "Guerreiro"
var class_color := Color(0.2, 0.85, 0.9)
var gravity: float = float(ProjectSettings.get_setting("physics/3d/default_gravity", 9.8)) * 1.65
var is_dead: bool = false
var is_dashing: bool = false
var is_blocking: bool = false
var is_plunging: bool = false
var is_climbing: bool = false
var dash_timer: float = 0.0
var dash_cooldown_timer: float = 0.0
var attack_cooldown: float = 0.0
var power_cooldown: float = 0.0
var power_cooldown_max: float = 3.0
var dash_dir := Vector3.FORWARD
var fury: float = 0.0
var fury_timer: float = 0.0
var potions: int = 3
var max_potions: int = 3
var shadow_energy: float = 100.0
var shadow_max: float = 100.0
var guard: float = 100.0
var has_architect_artifact: bool = false
var shadow_guide_active: bool = false
var shadow_guide_node: Node3D
var combo_step: int = 0
var jumps_used: int = 0
var blessings: Array[String] = []
var _initialized: bool = false
var _modifiers: Dictionary = {}
var _invulnerability: float = 0.0
var _parry_window: float = 0.0
var _stun_timer: float = 0.0
var _combo_window: float = 0.0
var _attack_elapsed: float = -1.0
var _attack_hit_time: float = 0.12
var _attack_duration: float = 0.36
var _attack_resolved: bool = false
var _attack_buffer: float = 0.0
var _attack_direction := Vector3.FORWARD
var _pending_power: float = -1.0
var _power_repeat: float = -1.0
var _power_direction := Vector3.FORWARD
var _perfect_dodge_used: bool = false
var _coyote_time: float = 0.0
var _jump_buffer: float = 0.0
var _near_ladder: bool = false
var _ladder_bottom := Vector3.ZERO
var _ladder_top := Vector3.UP * 3.0
var _ladder_detach_timer: float = 0.0
var _hud_timer: float = 0.0
@onready var visuals: Node3D = get_node_or_null("Visuals") as Node3D
@onready var spring_arm: SpringArm3D = get_node_or_null("SpringArm3D") as SpringArm3D

func _ready() -> void:
	add_to_group("player")
	collision_layer = Rules.PLAYER_LAYER
	collision_mask = Rules.WORLD_MASK | Rules.ENEMY_LAYER
	rotation = Vector3.ZERO
	if spring_arm:
		spring_arm.collision_mask = Rules.WORLD_MASK
		spring_arm.add_excluded_object(get_rid())
	setup_class_visuals()
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE

func _globals() -> Node:
	return get_node_or_null("/root/Globals")

func _run_active() -> bool:
	var globals := _globals()
	if globals and globals.get("run") is Dictionary:
		return bool(globals.get("run").get("active", false))
	return false

func setup_class_visuals() -> void:
	var globals := _globals()
	var chosen := str(globals.get("selected_class")) if globals else active_class
	if not CLASS_DEFAULTS.has(chosen):
		chosen = "Guerreiro"
	# Repainting a character cannot heal it or change its class mid-run.
	if _initialized and _run_active():
		chosen = active_class
	var changed := chosen != active_class
	active_class = chosen
	_recalculate_stats()
	if not _initialized or changed:
		hp = max_hp
		potions = max_potions
		shadow_energy = shadow_max
	_initialized = true
	var data: Dictionary = {}
	if globals and globals.get("classes_data") is Dictionary:
		data = globals.get("classes_data").get(active_class, {})
	class_color = data.get("color", class_color)
	if globals and globals.get("palettes_data") is Array:
		var palettes: Array = globals.get("palettes_data")
		var index := clampi(int(globals.get("selected_palette")), 0, maxi(0, palettes.size() - 1))
		if not palettes.is_empty():
			class_color = palettes[index].get("rune", class_color)
	if visuals:
		if visuals.has_method("set_class"):
			visuals.set_class(active_class)
		if visuals.has_method("set_appearance") and globals:
			visuals.set_appearance(str(globals.get("selected_gender")), int(globals.get("selected_palette")))
	hp_changed.emit(hp, max_hp)
	refresh_combat_state()

func _recalculate_stats() -> void:
	var data: Dictionary = CLASS_DEFAULTS.get(active_class, CLASS_DEFAULTS.Guerreiro).duplicate()
	var globals := _globals()
	if globals and globals.get("classes_data") is Dictionary:
		data.merge(globals.get("classes_data").get(active_class, {}), true)
	_modifiers = globals.get_player_modifiers() if globals and globals.has_method("get_player_modifiers") else {}
	max_hp = float(data.hp) + float(_modifiers.get("hp_bonus", 0.0)) + (40.0 if has_architect_artifact else 0.0) + (20.0 if has_blessing("vigor") else 0.0)
	attack_damage = float(data.damage) * float(_modifiers.get("damage_mult", 1.0))
	power_damage = float(data.power) * float(_modifiers.get("power_mult", 1.0))
	speed = 7.8 * float(data.speed_mult) * float(_modifiers.get("speed_mult", 1.0))
	speed *= (1.3 if has_architect_artifact else 1.0) * (1.12 if has_blessing("fleetfoot") else 1.0)
	max_potions = 3 + int(_modifiers.get("flask_bonus", 0))
	shadow_max = 100.0 + float(_modifiers.get("shadow_capacity_bonus", 0.0))
	hp = clampf(hp, 0.0, max_hp)
	potions = clampi(potions, 0, max_potions)
	shadow_energy = clampf(shadow_energy, 0.0, shadow_max)

func reset_for_run() -> void:
	_reset_transients()
	has_architect_artifact = false
	blessings.clear()
	_initialized = false
	setup_class_visuals()
	hp = max_hp
	shadow_energy = shadow_max
	potions = max_potions
	refresh_combat_state()

func reset_for_hub() -> void:
	reset_for_run()

func cancel_actions() -> void:
	# Room/portal transitions keep resources but cannot carry an in-flight strike.
	is_dashing = false
	is_blocking = false
	is_plunging = false
	is_climbing = false
	_near_ladder = false
	velocity = Vector3.ZERO
	dash_timer = 0.0
	_parry_window = 0.0
	_attack_elapsed = -1.0
	_attack_buffer = 0.0
	_pending_power = -1.0
	_power_repeat = -1.0
	_jump_buffer = 0.0
	_coyote_time = 0.0
	jumps_used = 0
	if is_inside_tree():
		for projectile in get_tree().get_nodes_in_group("combat_projectiles"):
			if projectile.get("source_actor") == self:
				projectile.queue_free()

func _reset_transients() -> void:
	is_dead = false
	is_dashing = false
	is_blocking = false
	is_plunging = false
	is_climbing = false
	_near_ladder = false
	velocity = Vector3.ZERO
	dash_timer = 0.0
	dash_cooldown_timer = 0.0
	attack_cooldown = 0.0
	power_cooldown = 0.0
	_invulnerability = 0.0
	_parry_window = 0.0
	_stun_timer = 0.0
	_combo_window = 0.0
	_attack_elapsed = -1.0
	_attack_buffer = 0.0
	_pending_power = -1.0
	_power_repeat = -1.0
	_jump_buffer = 0.0
	_coyote_time = 0.0
	fury = 0.0
	fury_timer = 0.0
	guard = 100.0
	combo_step = 0
	jumps_used = 0
	_visual_action("reset")
	_set_shadow(false)
	if is_inside_tree():
		for projectile in get_tree().get_nodes_in_group("combat_projectiles"):
			if projectile.get("source_actor") == self:
				projectile.queue_free()

func get_run_snapshot() -> Dictionary:
	return {"hp": hp, "class": active_class, "potions": potions, "fury": fury, "shadow_energy": shadow_energy, "artifact": has_architect_artifact, "blessings": blessings.duplicate()}

func apply_run_snapshot(snapshot: Dictionary) -> void:
	_reset_transients()
	var chosen := str(snapshot.get("class", active_class))
	if CLASS_DEFAULTS.has(chosen):
		active_class = chosen
	has_architect_artifact = bool(snapshot.get("artifact", false))
	blessings.clear()
	for id in snapshot.get("blessings", []):
		if BLESSINGS.has(str(id)) and not blessings.has(str(id)):
			blessings.append(str(id))
	_recalculate_stats()
	hp = clampf(float(snapshot.get("hp", max_hp)), 1.0, max_hp)
	potions = clampi(int(snapshot.get("potions", max_potions)), 0, max_potions)
	fury = clampf(float(snapshot.get("fury", 0.0)), 0.0, 100.0)
	shadow_energy = clampf(float(snapshot.get("shadow_energy", shadow_max)), 0.0, shadow_max)
	_initialized = true
	setup_class_visuals()
	hp_changed.emit(hp, max_hp)
	refresh_combat_state()

func has_blessing(id: String) -> bool:
	return blessings.has(id)

func apply_blessing(id: String) -> void:
	if not BLESSINGS.has(id) or blessings.has(id):
		return
	var previous_max := max_hp
	blessings.append(id)
	var globals := _globals()
	if globals and globals.has_method("add_blessing"):
		globals.add_blessing(id)
	_recalculate_stats()
	if max_hp > previous_max:
		heal(max_hp - previous_max)
	refresh_combat_state()

func obtain_architect_artifact() -> void:
	if has_architect_artifact:
		return
	has_architect_artifact = true
	_recalculate_stats()
	heal(40.0)
	artifact_obtained.emit()
	combat_event.emit("Selo do Arquiteto", Color(0.9, 0.75, 0.35))
	refresh_combat_state()

func heal(amount: float) -> void:
	if is_dead or amount <= 0.0:
		return
	var previous := hp
	hp = minf(hp + amount, max_hp)
	if hp != previous:
		hp_changed.emit(hp, max_hp)

func refill_potion(amount: int = 1) -> void:
	potions = clampi(potions + amount, 0, max_potions)
	refresh_combat_state()

func restore_resources(shadow_amount: float, fury_amount: float) -> void:
	shadow_energy = clampf(shadow_energy + shadow_amount, 0.0, shadow_max)
	fury = clampf(fury + fury_amount, 0.0, 100.0)
	refresh_combat_state()

func use_potion() -> bool:
	if is_dead or potions <= 0 or hp >= max_hp:
		return false
	potions -= 1
	heal(max_hp * 0.45)
	_visual_action("heal")
	_cue(1.0, Color(0.35, 1.0, 0.6), 0.4)
	refresh_combat_state()
	return true

func activate_fury() -> bool:
	if is_dead or fury < 100.0 or fury_timer > 0.0:
		return false
	fury = 0.0
	fury_timer = 7.0
	_invulnerability = maxf(_invulnerability, 0.2)
	_visual_action("fury")
	combat_event.emit("Fúria desperta", Color(1.0, 0.36, 0.28))
	_cue(2.0, Color(1.0, 0.25, 0.2), 0.5)
	refresh_combat_state()
	return true

func _gain_fury(amount: float) -> void:
	if fury_timer <= 0.0:
		fury = minf(100.0, fury + amount * float(_modifiers.get("fury_mult", 1.0)) * (1.5 if has_blessing("fury_flow") else 1.0))

func on_damage_dealt(amount: float, _target: Node, _kind: String) -> void:
	if amount <= 0.0 or is_dead:
		return
	_gain_fury(minf(amount * 0.24, 12.0))
	if has_blessing("lifesteal"):
		heal(amount * 0.07)
	if active_class == "Demônio" and fury_timer > 0.0:
		heal(amount * 0.04)

func take_damage(amount: float, source_position: Vector3 = Vector3.INF, kind: String = "normal") -> void:
	take_combat_hit({"damage": amount, "source_position": source_position, "kind": kind})

func take_combat_hit(hit: Dictionary) -> float:
	if is_dead:
		return 0.0
	var amount := maxf(float(hit.get("damage", 0.0)), 0.0)
	var kind := str(hit.get("kind", "normal"))
	var source_position: Vector3 = hit.get("source_position", Vector3.INF)
	if amount <= 0.0:
		return 0.0
	if is_dashing and kind != "void":
		if not _perfect_dodge_used:
			_perfect_dodge_used = true
			_gain_fury(18.0)
			combat_event.emit("Esquiva perfeita", Color(0.6, 0.95, 1.0))
		return 0.0
	if _invulnerability > 0.0 and kind != "void":
		return 0.0
	var frontal := source_position.is_finite() and _get_facing_dir().dot(Rules.flat_direction(global_position, source_position)) >= 0.20
	if is_blocking and frontal and kind != "hazard" and kind != "void":
		if _parry_window > 0.0:
			_parry_window = 0.0
			_invulnerability = 0.22
			guard = minf(100.0, guard + 18.0)
			_gain_fury(16.0)
			var source: Variant = hit.get("source")
			if is_instance_valid(source) and source.has_method("stun"):
				source.stun(1.1)
			if has_blessing("parry_lightning"):
				_area_hit(global_position, 4.5, power_damage * 0.8, "lightning", 0.7, true)
			combat_event.emit("Aparo perfeito", Color(0.95, 0.85, 0.4))
			_visual_action("parry")
			_cue(1.3, Color(1.0, 0.88, 0.4), 0.25)
			refresh_combat_state()
			return 0.0
		guard = maxf(0.0, guard - amount * 1.6)
		if guard > 0.0:
			amount *= 0.15 if active_class == "Tanque" else 0.28
			_gain_fury(3.0)
			if has_blessing("shield_echo"):
				amount *= 0.6
				_area_hit(global_position, 2.7, attack_damage * 0.35, "echo", 0.15, false)
		else:
			is_blocking = false
			_stun_timer = 0.6
			combat_event.emit("Guarda rompida", Color(1.0, 0.55, 0.3))
	amount *= float(_modifiers.get("damage_taken_mult", 1.0))
	if has_architect_artifact and kind == "boss":
		amount *= 0.6
	if fury_timer > 0.0:
		amount *= 0.7
	var previous := hp
	hp = maxf(0.0, hp - amount)
	_invulnerability = 0.34
	_gain_fury(minf(amount * 0.7, 15.0))
	if source_position.is_finite() and not is_blocking:
		var push := Rules.flat_direction(source_position, global_position)
		velocity.x += push.x * 3.5
		velocity.z += push.z * 3.5
	_visual_action("hit")
	hp_changed.emit(hp, max_hp)
	refresh_combat_state()
	if hp <= 0.0:
		is_dead = true
		is_blocking = false
		is_dashing = false
		_set_shadow(false)
		_visual_action("death")
		player_died.emit()
	return previous - hp

func set_blocking(active: bool) -> void:
	if is_dead or _stun_timer > 0.0 or is_dashing or is_plunging:
		active = false
	if active and not is_blocking:
		_parry_window = 0.28 if active_class == "Tanque" else 0.18
		_attack_elapsed = -1.0
		_pending_power = -1.0
		_power_repeat = -1.0
		_visual_action("block")
	if not active:
		_parry_window = 0.0
	is_blocking = active

func toggle_shadow_guide() -> void:
	if not is_dead:
		_set_shadow(not shadow_guide_active and shadow_energy >= 8.0)

func _set_shadow(active: bool) -> void:
	if active == shadow_guide_active:
		return
	shadow_guide_active = active
	if not active and is_instance_valid(shadow_guide_node):
		shadow_guide_node.queue_free()
		shadow_guide_node = null
	if active and get_parent() is Node3D:
		shadow_guide_node = Effect.spawn(get_parent(), global_position, 0.55, Color(0.62, 0.28, 0.95, 0.65), 36000.0)
	shadow_toggled.emit(active)
	refresh_combat_state()

func _update_shadow(delta: float) -> void:
	if shadow_guide_active:
		var used := minf(shadow_energy, 8.0 * delta)
		shadow_energy -= used
		heal(used * 0.25)
		if is_instance_valid(shadow_guide_node):
			var point := global_position - _get_facing_dir() * 1.0 + Vector3.UP * 0.15
			shadow_guide_node.global_position = shadow_guide_node.global_position.lerp(point, minf(1.0, delta * 6.0))
			shadow_guide_node.rotate_y(delta * 1.2)
		if shadow_energy <= 0.0:
			_set_shadow(false)
	else:
		shadow_energy = minf(shadow_max, shadow_energy + delta * 5.0)

func _get_facing_dir() -> Vector3:
	return Vector3.FORWARD.rotated(Vector3.UP, visuals.rotation.y if visuals else 0.0)

func _action_pressed(action: String) -> bool:
	return InputMap.has_action(action) and Input.is_action_pressed(action)

func _action_just_pressed(action: String) -> bool:
	return InputMap.has_action(action) and Input.is_action_just_pressed(action)

func _action_axis(negative: String, positive: String) -> float:
	return Input.get_axis(negative, positive) if InputMap.has_action(negative) and InputMap.has_action(positive) else 0.0

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and _action_pressed("camera_orbit") and spring_arm:
		spring_arm.rotation.y -= event.relative.x * 0.004
		spring_arm.rotation.x = clampf(spring_arm.rotation.x - event.relative.y * 0.004, -1.05, 0.12)

func _physics_process(delta: float) -> void:
	if is_dead:
		return
	_update_timers(delta)
	_update_shadow(delta)
	_update_camera(delta)
	var input_dir := Vector2(_action_axis("move_left", "move_right"), _action_axis("move_forward", "move_back")).limit_length(1.0)
	var move_dir := Vector3(input_dir.x, 0.0, input_dir.y)
	if spring_arm:
		move_dir = move_dir.rotated(Vector3.UP, spring_arm.rotation.y)
	if _action_just_pressed("shadow"):
		toggle_shadow_guide()
	if _action_just_pressed("potion"):
		use_potion()
	if _action_just_pressed("fury"):
		activate_fury()
	if _action_just_pressed("jump"):
		_jump_buffer = 0.12
	if is_on_floor():
		_coyote_time = 0.10
		jumps_used = 0
	set_blocking(_action_pressed("block"))
	if _action_just_pressed("dash"):
		start_dash(move_dir)
	if _action_just_pressed("attack"):
		perform_attack()
	if _action_just_pressed("power"):
		cast_class_power()
	if _near_ladder and _ladder_detach_timer <= 0.0 and absf(input_dir.y) > 0.2 and not is_dashing:
		is_climbing = true
	if is_climbing:
		_update_ladder(delta, input_dir.y)
		return
	if _jump_buffer > 0.0 and not is_dashing and not is_plunging and _stun_timer <= 0.0:
		try_jump()
	if is_dashing:
		velocity = dash_dir * dash_speed * (1.15 if fury_timer > 0.0 else 1.0)
		move_and_slide()
		dash_timer -= delta
		if dash_timer <= 0.0:
			_finish_dash()
		_update_locomotion()
		return
	if not is_on_floor():
		velocity.y -= gravity * delta
	if is_plunging:
		velocity.y = -19.0
	var movement_factor := 0.32 if is_blocking else (0.58 if _attack_elapsed >= 0.0 or _pending_power >= 0.0 else 1.0)
	if fury_timer > 0.0:
		movement_factor *= 1.13
	if _stun_timer > 0.0:
		movement_factor = 0.0
	var move_speed := speed * movement_factor
	velocity.x = move_toward(velocity.x, move_dir.x * move_speed, acceleration * delta)
	velocity.z = move_toward(velocity.z, move_dir.z * move_speed, acceleration * delta)
	if move_dir.length() > 0.1 and not is_blocking and _attack_elapsed < 0.0 and visuals:
		visuals.rotation.y = lerp_angle(visuals.rotation.y, atan2(-move_dir.x, -move_dir.z), minf(1.0, rotation_speed * delta))
	var was_on_floor := is_on_floor()
	move_and_slide()
	if is_on_floor() and not was_on_floor:
		jumps_used = 0
		if is_plunging:
			is_plunging = false
			_area_hit(global_position, 3.0 * _range_multiplier(false), attack_damage * 1.6 * _fury_damage(), "plunge", 0.65, true)
			_cue(3.0, class_color, 0.3)
			_visual_action("land")
	_update_locomotion()

func _update_timers(delta: float) -> void:
	dash_cooldown_timer = maxf(0.0, dash_cooldown_timer - delta)
	attack_cooldown = maxf(0.0, attack_cooldown - delta)
	power_cooldown = maxf(0.0, power_cooldown - delta)
	_invulnerability = maxf(0.0, _invulnerability - delta)
	_parry_window = maxf(0.0, _parry_window - delta)
	_stun_timer = maxf(0.0, _stun_timer - delta)
	_coyote_time = maxf(0.0, _coyote_time - delta)
	_jump_buffer = maxf(0.0, _jump_buffer - delta)
	_ladder_detach_timer = maxf(0.0, _ladder_detach_timer - delta)
	_attack_buffer = maxf(0.0, _attack_buffer - delta)
	_combo_window = maxf(0.0, _combo_window - delta)
	fury_timer = maxf(0.0, fury_timer - delta)
	if not is_blocking:
		guard = minf(100.0, guard + delta * 24.0)
	if _attack_elapsed >= 0.0:
		_attack_elapsed += delta
		if not _attack_resolved and _attack_elapsed >= _attack_hit_time:
			_attack_resolved = true
			_resolve_basic_attack()
		if _attack_elapsed >= _attack_duration:
			_attack_elapsed = -1.0
			if _attack_buffer > 0.0:
				_attack_buffer = 0.0
				perform_attack()
	if _pending_power >= 0.0:
		_pending_power -= delta
		if _pending_power < 0.0:
			_release_power(1.0)
			if has_blessing("double_cast"):
				_power_repeat = 0.28
	elif _power_repeat >= 0.0:
		_power_repeat -= delta
		if _power_repeat < 0.0:
			_release_power(0.6)
	_hud_timer -= delta
	if _hud_timer <= 0.0:
		_hud_timer = 0.1
		refresh_combat_state()

func _update_camera(delta: float) -> void:
	if not spring_arm:
		return
	spring_arm.rotation.y -= _action_axis("look_left", "look_right") * 2.2 * delta
	spring_arm.rotation.x = clampf(spring_arm.rotation.x - _action_axis("look_up", "look_down") * 1.6 * delta, -1.05, 0.12)
	if _action_just_pressed("camera_reset"):
		spring_arm.rotation.y = visuals.rotation.y if visuals else 0.0
		spring_arm.rotation.x = -0.35

func try_jump() -> bool:
	if is_dead or is_plunging or is_dashing or _stun_timer > 0.0:
		return false
	if is_on_floor() or _coyote_time > 0.0:
		jumps_used = 1
	elif jumps_used < 2:
		jumps_used = maxi(jumps_used + 1, 2)
	else:
		return false
	velocity.y = jump_velocity * (0.92 if jumps_used == 2 else 1.0)
	_jump_buffer = 0.0
	_coyote_time = 0.0
	is_blocking = false
	_visual_action("double_jump" if jumps_used == 2 else "jump")
	if jumps_used == 2:
		_cue(0.8, class_color, 0.2)
	return true

func start_dash(move_dir: Vector3 = Vector3.ZERO) -> void:
	if is_dead or is_dashing or dash_cooldown_timer > 0.0 or _stun_timer > 0.0:
		return
	is_dashing = true
	is_blocking = false
	is_plunging = false
	is_climbing = false
	_attack_elapsed = -1.0
	_pending_power = -1.0
	_power_repeat = -1.0
	dash_timer = dash_duration
	dash_cooldown_timer = maxf(0.3, dash_cooldown - (0.12 if has_blessing("fleetfoot") else 0.0))
	_perfect_dodge_used = false
	dash_dir = move_dir.normalized() if move_dir.length() > 0.1 else _get_facing_dir()
	dash_dir.y = 0.0
	if visuals:
		visuals.rotation.y = atan2(-dash_dir.x, -dash_dir.z)
	_visual_action("dash")
	_cue(0.7, class_color, dash_duration)

func _finish_dash() -> void:
	is_dashing = false
	velocity.x *= 0.3
	velocity.z *= 0.3
	if has_blessing("explosive_dash"):
		_area_hit(global_position, 2.5, attack_damage * 0.8 * _fury_damage(), "dash", 0.35, true)
		_cue(2.5, Color(1.0, 0.6, 0.2), 0.25)

func perform_attack() -> void:
	if is_dead or is_dashing or is_blocking or _stun_timer > 0.0 or _pending_power >= 0.0:
		return
	if _attack_elapsed >= 0.0:
		_attack_buffer = maxf(0.05, _attack_duration - _attack_elapsed + 0.05)
		return
	if attack_cooldown > 0.0 or is_plunging:
		return
	if not is_on_floor() and jumps_used > 0:
		is_plunging = true
		velocity.y = -19.0
		attack_cooldown = 0.5
		_visual_action("plunge")
		return
	combo_step = combo_step % 3 + 1 if _combo_window > 0.0 else 1
	_combo_window = 0.95
	_attack_elapsed = 0.0
	_attack_resolved = false
	_attack_hit_time = 0.09 if active_class == "Demônio" else 0.13
	_attack_duration = 0.27 if active_class == "Demônio" else 0.38
	if active_class == "Tanque":
		_attack_hit_time = 0.20
		_attack_duration = 0.48
	if fury_timer > 0.0:
		_attack_duration *= 0.78
	attack_cooldown = _attack_duration
	_attack_direction = _get_facing_dir()
	if active_class in ["Arqueiro", "Mago", "Bruxo"]:
		_attack_direction = _aim_direction(_attack_direction)
	_visual_action("attack_%d" % combo_step)

func _resolve_basic_attack() -> void:
	var damage := attack_damage * _fury_damage() * (1.5 if combo_step == 3 else 1.0)
	var statuses := _hit_statuses(false)
	match active_class:
		"Arqueiro":
			_fire(_attack_direction, damage, 32.0, 0.13, 0.65, "arrow", 1 if combo_step == 3 else 0, statuses, "basic")
		"Mago":
			_fire(_attack_direction, damage, 21.0, 0.20, 0.62, "orb", 0, statuses, "basic")
		"Bruxo":
			_fire(_attack_direction, damage, 16.0, 0.30, 0.40, "orb", 0, statuses, "basic")
		_:
			var reach := (2.4 if active_class == "Tanque" else 2.6) * _range_multiplier(false)
			var half_angle := 1.0 if combo_step != 3 else 1.35
			Effect.spawn(_combat_parent(), global_position + Vector3.UP * 0.8, reach, class_color, 0.18, _attack_direction, half_angle)
			for enemy in get_tree().get_nodes_in_group("enemies"):
				if Rules.can_melee(self, enemy, _attack_direction, reach, half_angle):
					Rules.deliver_hit(enemy, _make_hit(damage, "basic", Rules.flat_direction(global_position, enemy.global_position) * (7.0 if combo_step == 3 else 2.0), 0.48 if combo_step == 3 else 0.06, combo_step == 3, statuses))

func cast_class_power() -> void:
	if is_dead or is_dashing or is_blocking or is_plunging or _stun_timer > 0.0 or power_cooldown > 0.0:
		return
	_attack_elapsed = -1.0
	_pending_power = 0.22
	power_cooldown = {"Guerreiro": 2.6, "Tanque": 4.4, "Arqueiro": 2.9, "Mago": 3.8, "Bruxo": 4.0, "Demônio": 3.4}.get(active_class, 3.0)
	if fury_timer > 0.0:
		power_cooldown *= 0.68
	power_cooldown_max = power_cooldown
	_power_direction = _get_facing_dir()
	if active_class in ["Guerreiro", "Arqueiro", "Mago", "Bruxo"]:
		_power_direction = _aim_direction(_power_direction)
	_visual_action("power")

func _aim_direction(forward: Vector3) -> Vector3:
	# A narrow visible-target assist makes elevated archers reachable with a pad.
	# It preserves the facing cone and never selects targets through a wall.
	var best_direction := forward
	var best_score := INF
	var origin := global_position + Vector3.UP
	for enemy in get_tree().get_nodes_in_group("enemies"):
		if not is_instance_valid(enemy) or enemy.get("is_dead") == true:
			continue
		var to_target: Vector3 = Rules.actor_center(enemy) - origin
		var distance := to_target.length()
		var flat := Vector3(to_target.x, 0.0, to_target.z).normalized()
		var alignment := forward.dot(flat)
		if distance > 22.0 or distance < 0.1 or alignment < 0.90:
			continue
		if not Rules.line_of_sight(self, origin, Rules.actor_center(enemy)):
			continue
		var score := (1.0 - alignment) * 12.0 + distance * 0.025
		if score < best_score:
			best_score = score
			best_direction = to_target.normalized()
	return best_direction

func _release_power(multiplier: float) -> void:
	var damage := power_damage * multiplier * _fury_damage()
	var statuses := _hit_statuses(true)
	match active_class:
		"Tanque":
			var radius := 4.6 * _range_multiplier(false)
			_area_hit(global_position, radius, damage, "power", 1.2, true)
			_cue(radius, class_color, 0.35)
		"Arqueiro":
			_fire(_power_direction, damage, 38.0, 0.19, 0.8, "arrow", 8, statuses, "power", true)
		"Mago":
			for angle in [-0.24, 0.0, 0.24]:
				_fire(_power_direction.rotated(Vector3.UP, angle), damage * 0.75, 23.0, 0.30, 0.78, "orb", 0, statuses)
		"Bruxo":
			statuses.append({"id": "curse", "duration": 5.0, "potency": power_damage * 0.18 * multiplier})
			_fire(_power_direction, damage * 0.65, 19.0, 0.38, 0.82, "orb", 1, statuses)
		"Demônio":
			var center := global_position + _power_direction * 2.6
			_area_hit(center, 2.8 * _range_multiplier(false), damage, "power", 0.55, true)
			Effect.spawn(_combat_parent(), center + Vector3.UP * 0.12, 2.8, Color(1.0, 0.2, 0.35), 0.35)
		_:
			_fire(_power_direction, damage, 22.0, 0.60, 0.70, "wave", 4, statuses, "power", true)

func _fury_damage() -> float:
	return 1.45 if fury_timer > 0.0 else 1.0

func _range_multiplier(projectile: bool = true) -> float:
	return (1.8 if has_architect_artifact and projectile else 1.0) * (1.25 if has_blessing("arcane_reach") else 1.0)

func _hit_statuses(_power: bool) -> Array:
	var result: Array = []
	if has_blessing("shadow_bleed") and shadow_guide_active:
		result.append({"id": "bleed", "duration": 4.0, "potency": 4.0})
	if has_blessing("frost_bite"):
		result.append({"id": "slow", "duration": 3.0, "potency": 0.45})
	return result

func _make_hit(damage: float, kind: String, knockback: Vector3, stun_time: float, break_guard: bool, statuses: Array) -> Dictionary:
	return {"damage": damage, "source": self, "source_position": global_position, "kind": kind, "knockback": knockback, "stun": stun_time, "guard_break": break_guard, "statuses": statuses}

func _area_hit(center: Vector3, radius: float, damage: float, kind: String, stun_time: float, break_guard: bool) -> void:
	for enemy in get_tree().get_nodes_in_group("enemies"):
		if not is_instance_valid(enemy) or enemy.get("is_dead") == true:
			continue
		var offset: Vector3 = enemy.global_position - center
		if absf(offset.y) > 2.0:
			continue
		offset.y = 0.0
		if offset.length() <= radius and Rules.line_of_sight(self, Rules.actor_center(self), Rules.actor_center(enemy)):
			Rules.deliver_hit(enemy, _make_hit(damage, kind, offset.normalized() * 6.0, stun_time, break_guard, _hit_statuses(true)))

func _fire(direction: Vector3, damage: float, projectile_speed: float, radius: float, life: float, visual_kind: String, pierces: int, statuses: Array, kind: String = "power", guard_break: bool = false) -> void:
	var projectile := Projectile.new()
	projectile.configure({"direction": direction, "damage": damage, "speed": projectile_speed, "radius": radius, "lifetime": life * _range_multiplier(), "source_actor": self, "target_group": "enemies", "color": class_color, "visual_kind": visual_kind, "pierces": pierces, "ricochets": 1 if has_blessing("ricochet") else 0, "statuses": statuses, "kind": kind, "guard_break": guard_break, "stun_duration": 0.25 if guard_break else 0.05, "knockback": 5.0 if guard_break else 2.0})
	_combat_parent().add_child(projectile)
	projectile.global_position = global_position + Vector3.UP * 1.0

func set_ladder(first: Variant, top: Variant = null) -> void:
	if first is bool:
		if not first:
			clear_ladder()
			return
		_ladder_bottom = global_position
		_ladder_top = global_position + Vector3.UP * 3.0
	elif first is Vector3 and top is Vector3:
		_ladder_bottom = first
		_ladder_top = top
	else:
		return
	_near_ladder = true

func clear_ladder() -> void:
	_near_ladder = false
	is_climbing = false

func _update_ladder(_delta: float, input_y: float) -> void:
	is_blocking = false
	is_plunging = false
	if _jump_buffer > 0.0:
		clear_ladder()
		_ladder_detach_timer = 0.4
		jumps_used = 1
		velocity = -_get_facing_dir() * 2.0 + Vector3.UP * jump_velocity
		_jump_buffer = 0.0
		_visual_action("jump")
		return
	var point := Vector3(_ladder_bottom.x, global_position.y, _ladder_bottom.z)
	velocity = (point - global_position) * 8.0
	velocity.y = -input_y * 3.6
	move_and_slide()
	_visual_action("climb")
	if global_position.y >= _ladder_top.y and input_y < 0.0:
		global_position = _ladder_top + _get_facing_dir() * 0.65 + Vector3.UP * 0.12
		clear_ladder()
		_ladder_detach_timer = 0.4
	elif global_position.y <= _ladder_bottom.y and input_y > 0.0:
		clear_ladder()
		_ladder_detach_timer = 0.4

func _visual_action(action: String) -> void:
	if visuals and visuals.has_method("play_action"):
		visuals.play_action(action)

func _update_locomotion() -> void:
	if visuals and visuals.has_method("set_locomotion"):
		visuals.set_locomotion(Vector2(velocity.x, velocity.z).length(), is_on_floor())

func _cue(radius: float, color: Color, duration: float) -> void:
	if get_parent() is Node3D:
		Effect.spawn(_combat_parent(), global_position + Vector3.UP * 0.08, radius, color, duration)

func _combat_parent() -> Node3D:
	var content := get_parent().get_node_or_null("WorldContent")
	return content as Node3D if content is Node3D else get_parent() as Node3D

func refresh_combat_state() -> void:
	combat_state_changed.emit({"hp": hp, "max_hp": max_hp, "fury": fury, "fury_active": fury_timer > 0.0, "fury_time": fury_timer, "potions": potions, "max_potions": max_potions, "shadow_energy": shadow_energy, "shadow_max": shadow_max, "shadow_active": shadow_guide_active, "guard": guard, "block": is_blocking, "dash_cooldown": dash_cooldown_timer, "power_cooldown": power_cooldown, "power_cooldown_max": power_cooldown_max, "combo": combo_step, "class": active_class, "artifact": has_architect_artifact})

