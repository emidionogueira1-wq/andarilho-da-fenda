extends SceneTree

const PlayerScript = preload("res://scripts/player.gd")
const EnemyScript = preload("res://scripts/enemy.gd")
const ProjectileScript = preload("res://scripts/combat/combat_projectile.gd")
var arena: Node3D
var player
var globals
var results: Array[Dictionary] = []
var death_count: int = 0

func _initialize() -> void:
    call_deferred("_run")

func _check(condition: bool, test: String, values: Variant = null) -> void:
    results.append({"test": test, "passed": condition, "values": values})
    print(("PASS " if condition else "FAIL ") + test + " " + str(values))

func _enemy(at: Vector3, archetype: String = "sentinel"):
    var enemy = EnemyScript.new()
    enemy.setup_archetype(archetype)
    arena.add_child(enemy)
    enemy.global_position = at
    enemy.set_physics_process(false)
    return enemy

func _wall(at: Vector3, size: Vector3) -> StaticBody3D:
    var wall := StaticBody3D.new()
    var shape := CollisionShape3D.new()
    var box := BoxShape3D.new()
    box.size = size
    shape.shape = box
    wall.add_child(shape)
    arena.add_child(wall)
    wall.global_position = at
    return wall

func _projectile(at: Vector3, extra: Dictionary = {}):
    var projectile = ProjectileScript.new()
    var data := {"speed": 100.0, "radius": 0.12, "lifetime": 1.0, "direction": Vector3.FORWARD, "damage": 20.0, "source_actor": player}
    data.merge(extra, true)
    projectile.configure(data)
    arena.add_child(projectile)
    projectile.global_position = at
    projectile.set_physics_process(false)
    return projectile

func _clear_enemies() -> void:
    for enemy in get_nodes_in_group("enemies"):
        enemy.queue_free()
    for projectile in get_nodes_in_group("combat_projectiles"):
        projectile.queue_free()
    await process_frame
    await physics_frame

func _run() -> void:
    if not _test_environment_safe():
        quit(2)
        return
    globals = root.get_node("Globals")
    # In-memory profile only; tests use an isolated user-data directory.
    globals.profile = globals._default_profile()
    globals.profile.equipped_amulets = []
    globals.run = globals._default_run()
    arena = Node3D.new()
    root.add_child(arena)
    current_scene = arena
    _wall(Vector3(0, -0.5, 0), Vector3(120, 1, 120))
    player = PlayerScript.new()
    var visuals := Node3D.new()
    visuals.name = "Visuals"
    player.add_child(visuals)
    var collision := CollisionShape3D.new()
    var capsule := CapsuleShape3D.new()
    capsule.radius = 0.4
    capsule.height = 1.8
    collision.shape = capsule
    collision.position.y = 0.9
    player.add_child(collision)
    arena.add_child(player)
    player.set_physics_process(false)
    await physics_frame
    await physics_frame
    _check(is_equal_approx(player.max_hp, 110.0), "Base class stats", player.max_hp)

    player.hp = 50.0
    player.setup_class_visuals()
    _check(is_equal_approx(player.hp, 50.0), "Appearance refresh never heals", player.hp)
    var base_speed: float = player.speed
    player.obtain_architect_artifact()
    player.obtain_architect_artifact()
    _check(is_equal_approx(player.max_hp, 150.0) and is_equal_approx(player.speed, base_speed * 1.3), "Artifact is idempotent and speed +30%", [player.max_hp, player.speed])
    _check(is_equal_approx(player._range_multiplier(), 1.8), "Artifact projectile reach +80%", player._range_multiplier())
    player.hp = player.max_hp
    player._invulnerability = 0.0
    player.take_damage(20.0, Vector3(0, 0, 2), "boss")
    _check(is_equal_approx(player.hp, 138.0), "Artifact reduces boss damage by40%", player.hp)
    player.reset_for_run()
    _check(not player.has_architect_artifact and is_equal_approx(player.max_hp, 110.0) and is_equal_approx(player.speed, base_speed), "New run clears artifact stats")

    player.start_dash(Vector3.FORWARD)
    var dash_hp: float = player.hp
    player.take_damage(20.0, Vector3(0, 0, -2), "normal")
    _check(player.hp == dash_hp and player.fury > 0.0 and is_equal_approx(player.dash_timer, 0.16), "Dash iframe and perfect dodge", [player.hp, player.fury, player.dash_timer])
    player._finish_dash()
    player._invulnerability = 0.0
    player.take_damage(20.0, Vector3(0, 0, -2), "normal")
    _check(is_equal_approx(player.hp, dash_hp - 20.0), "Damage resumes after dash")
    player.reset_for_run()
    var attacker = _enemy(Vector3(0, 0, -2))
    player.set_blocking(true)
    player.take_combat_hit({"damage": 20.0, "source_position": attacker.global_position, "source": attacker})
    _check(is_equal_approx(player.hp, 110.0) and attacker.state == "stunned", "Timed frontal parry stuns attacker", attacker.state)
    player._invulnerability = 0.0
    player._parry_window = 0.0
    player.take_damage(20.0, Vector3(0, 0, -2))
    _check(is_equal_approx(player.hp, 104.4), "Held front block reduces damage", player.hp)
    player._invulnerability = 0.0
    player.take_damage(20.0, Vector3(0, 0, 2))
    _check(is_equal_approx(player.hp, 84.4), "Block leaves rear vulnerable", player.hp)
    await _clear_enemies()
    player.reset_for_run()
    var front = _enemy(Vector3(0, 0, -2.0))
    var rear = _enemy(Vector3(0, 0, 2.0))
    await physics_frame
    player.combo_step = 1
    player._resolve_basic_attack()
    _check(front.hp < front.max_hp and rear.hp == rear.max_hp, "Melee cone excludes enemies behind", [front.hp, rear.hp])
    front.hp = front.max_hp
    var wall := _wall(Vector3(0, 1.1, -1.0), Vector3(3, 2.2, 0.2))
    await physics_frame
    await physics_frame
    player._resolve_basic_attack()
    _check(front.hp == front.max_hp, "Melee cannot cross a wall", front.hp)
    wall.queue_free()
    await _clear_enemies()

    var target = _enemy(Vector3(0, 0, -4.0))
    await physics_frame
    var arrow = _projectile(Vector3(0, 1, 0))
    arrow.advance(0.1)
    _check(is_equal_approx(target.hp, target.max_hp - 20.0), "Fast projectile hits swept target between frames", target.hp)
    target.hp = target.max_hp
    wall = _wall(Vector3(0, 1.1, -2.0), Vector3(3, 2.2, 0.12))
    await physics_frame
    await physics_frame
    arrow = _projectile(Vector3(0, 1, 0))
    arrow.advance(0.1)
    _check(target.hp == target.max_hp and arrow._finished, "Swept projectile stops at thin wall", target.hp)
    wall.queue_free()
    await _clear_enemies()

    var veteran = _enemy(Vector3(0, 0, -2), "veteran")
    veteran.rotation.y = PI
    var protected: float = veteran.take_combat_hit({"damage": 20.0, "source_position": Vector3.ZERO})
    var exposed: float = veteran.take_combat_hit({"damage": 20.0, "source_position": Vector3(0, 0, -4)})
    _check(is_equal_approx(protected, 3.6) and is_equal_approx(exposed, 20.0), "Veteran front shield and rear opening", [protected, exposed])
    veteran.take_combat_hit({"damage": 1.0, "source_position": Vector3.ZERO, "guard_break": true})
    _check(veteran.shield <= 0.0 and veteran.state == "stunned", "Third-strike/power can break shield")
    await _clear_enemies()
    player.reset_for_run()
    player.hp = 50.0
    player.shadow_energy = 8.0
    player.toggle_shadow_guide()
    player._update_shadow(1.0)
    _check(is_equal_approx(player.hp, 52.0) and is_zero_approx(player.shadow_energy) and not player.shadow_guide_active, "Shadow heals2/s and consumes finite energy", [player.hp, player.shadow_energy])
    player._update_shadow(2.0)
    _check(is_equal_approx(player.shadow_energy, 10.0), "Shadow recharges while off", player.shadow_energy)
    var before_potions: int = player.potions
    player.use_potion()
    _check(player.potions == before_potions - 1 and player.hp > 52.0, "Potion consumes one charge and heals")
    player.fury = 100.0
    _check(player.activate_fury() and player.fury == 0.0 and player.fury_timer > 0.0, "Fury activates only after filling meter")

    player.reset_for_run()
    player._coyote_time = 0.1
    var first_jump: bool = player.try_jump()
    player._coyote_time = 0.0
    var second_jump: bool = player.try_jump()
    var third_jump: bool = player.try_jump()
    _check(first_jump and second_jump and not third_jump and player.jumps_used == 2, "Exactly two jumps per airtime")
    player.perform_attack()
    _check(player.is_plunging and player.velocity.y < -10.0, "Air attack starts downward plunge")
    player.reset_for_run()
    player.apply_blessing("vigor")
    player.apply_blessing("vigor")
    player.apply_blessing("fleetfoot")
    _check(is_equal_approx(player.max_hp, 130.0) and is_equal_approx(player.speed, 7.8 * 1.12), "Blessing stats idempotent", [player.max_hp, player.speed])
    player.obtain_architect_artifact()
    player.hp = 65.0
    player.potions = 1
    globals.run.active = true
    var snapshot: Dictionary = player.get_run_snapshot()
    player.reset_for_run()
    player.apply_run_snapshot(snapshot)
    _check(is_equal_approx(player.hp, 65.0) and player.max_hp == 170.0 and player.potions == 1 and player.has_blessing("fleetfoot"), "Run snapshot restores resources and derived stats", player.get_run_snapshot())
    globals.run.active = false
    player.reset_for_run()

    # Real consequences of the four master blessings, then the support set.
    player.reset_for_run()
    var blast_target = _enemy(Vector3(0, 0, -2))
    player.apply_blessing("explosive_dash")
    player.start_dash()
    player._finish_dash()
    _check(blast_target.hp < blast_target.max_hp, "Explosive dash damages nearby enemies", blast_target.hp)
    await _clear_enemies()
    player.reset_for_run()
    player.apply_blessing("ricochet")
    var bounce_a = _enemy(Vector3(0, 0, -3))
    var bounce_b = _enemy(Vector3(2, 0, -5))
    await physics_frame
    var bounced = _projectile(Vector3(0, 1, 0), {"ricochets": 1, "speed": 45.0})
    bounced.advance(0.1)
    bounced.advance(0.1)
    _check(bounce_a.hp < bounce_a.max_hp and bounce_b.hp < bounce_b.max_hp, "Ricochet transfers to a second visible target", [bounce_a.hp, bounce_b.hp])
    await _clear_enemies()
    player.reset_for_run()
    player.apply_blessing("parry_lightning")
    var lightning_target = _enemy(Vector3(0, 0, -2))
    await physics_frame
    player.set_blocking(true)
    player.take_combat_hit({"damage": 10.0, "source": lightning_target, "source_position": lightning_target.global_position})
    _check(lightning_target.hp < lightning_target.max_hp and player.hp == player.max_hp, "Parry lightning counterattacks without harming player")
    await _clear_enemies()
    player.reset_for_run()
    player.apply_blessing("shadow_bleed")
    player.toggle_shadow_guide()
    var bleed_target = _enemy(Vector3(0, 0, -2))
    await physics_frame
    player.combo_step = 1
    player._resolve_basic_attack()
    var bleed_before: float = bleed_target.hp
    bleed_target._update_statuses(1.0)
    _check(bleed_target.hp < bleed_before and bleed_target.statuses.has("bleed"), "Shadow bleed keeps damaging after impact", [bleed_before, bleed_target.hp])
    await _clear_enemies()
    player.reset_for_run()
    player.apply_blessing("lifesteal")
    player.hp = 50.0
    var drain_target = _enemy(Vector3(0, 0, -2))
    await physics_frame
    player.combo_step = 1
    player._resolve_basic_attack()
    _check(player.hp > 50.0, "Lifesteal heals from actual delivered damage", player.hp)
    await _clear_enemies()
    player.reset_for_run()
    player.apply_blessing("double_cast")
    player.cast_class_power()
    player._update_timers(0.23)
    player._update_timers(0.29)
    var duplicate_casts := get_nodes_in_group("combat_projectiles").filter(func(p): return not p.is_queued_for_deletion()).size()
    _check(duplicate_casts == 2, "Double cast releases a second power", duplicate_casts)
    await _clear_enemies()
    player.reset_for_run()
    player.on_damage_dealt(20.0, null, "basic")
    var normal_fury: float = player.fury
    player.fury = 0.0
    player.apply_blessing("fury_flow")
    player.on_damage_dealt(20.0, null, "basic")
    _check(player.fury > normal_fury, "Fury flow increases meter generation", [normal_fury, player.fury])
    player.reset_for_run()
    player.apply_blessing("shield_echo")
    var echo_target = _enemy(Vector3(0, 0, -2))
    player.set_blocking(true)
    player._parry_window = 0.0
    player.take_combat_hit({"damage": 20.0, "source_position": echo_target.global_position, "source": echo_target})
    _check(is_equal_approx(player.hp, 106.64) and echo_target.hp < echo_target.max_hp, "Shield echo improves block and retaliates", [player.hp, echo_target.hp])
    await _clear_enemies()
    player.reset_for_run()
    player.apply_blessing("frost_bite")
    var frost_target = _enemy(Vector3(0, 0, -2))
    await physics_frame
    player.combo_step = 1
    player._resolve_basic_attack()
    _check(frost_target.statuses.has("slow"), "Frost bite applies slow on basic strikes", frost_target.statuses)
    await _clear_enemies()
    player.reset_for_run()
    var elevated = _enemy(Vector3(0, 3, -7), "archer")
    await physics_frame
    globals.selected_class = "Arqueiro"
    player.setup_class_visuals()
    player.perform_attack()
    player._update_timers(0.2)
    for shot in get_nodes_in_group("combat_projectiles"):
        if not shot.is_queued_for_deletion():
            shot.set_physics_process(false)
            shot.advance(0.3)
    _check(elevated.hp < elevated.max_hp, "Ranged aim can reach elevated archers", elevated.hp)
    await _clear_enemies()
    globals.selected_class = "Guerreiro"
    player.reset_for_run()
    var combo_target = _enemy(Vector3(0, 0, -2))
    combo_target.max_hp = 500.0
    combo_target.hp = 500.0
    await physics_frame
    player.perform_attack()
    player.perform_attack()
    player._update_timers(0.40)
    player.perform_attack()
    player._update_timers(0.40)
    player._update_timers(0.40)
    _check(player.combo_step == 3 and combo_target.hp < 420.0 and combo_target.state == "stunned", "Buffered three-hit combo finishes with stun", [player.combo_step, combo_target.hp, combo_target.state])
    await _clear_enemies()
    player.reset_for_run()
    player.cast_class_power()
    player.start_dash()
    player._update_timers(0.30)
    var canceled_casts := get_nodes_in_group("combat_projectiles").filter(func(p): return not p.is_queued_for_deletion()).size()
    _check(canceled_casts == 0, "Dash cancels an unfinished power cast", canceled_casts)
    player.reset_for_run()
    var mappings_ok := true
    for action in ["move_left", "move_right", "move_forward", "move_back", "jump", "dash", "attack", "power", "block", "fury", "potion", "shadow"]:
        mappings_ok = mappings_ok and InputMap.has_action(action) and not InputMap.action_get_events(action).is_empty()
    var controller_button := InputEventJoypadButton.new()
    controller_button.device = 2
    controller_button.button_index = JOY_BUTTON_A
    controller_button.pressed = true
    Input.parse_input_event(controller_button)
    Input.flush_buffered_events()
    _check(mappings_ok and Input.is_action_pressed("jump"), "InputMap accepts controller device2 without manual index assumptions")
    controller_button = controller_button.duplicate()
    controller_button.pressed = false
    Input.parse_input_event(controller_button)
    Input.flush_buffered_events()

    var class_results: Dictionary = {}
    for class_key in PlayerScript.CLASS_DEFAULTS.keys():
        globals.selected_class = class_key
        player.reset_for_run()
        player.cast_class_power()
        player._update_timers(0.23)
        var count := get_nodes_in_group("combat_projectiles").filter(func(p): return not p.is_queued_for_deletion()).size()
        class_results[class_key] = {"hp": player.max_hp, "damage": player.attack_damage, "power": player.power_damage, "projectiles": count}
        _check(player.power_cooldown > 0.0, "Class special fires: " + str(class_key), class_results[class_key])
        await _clear_enemies()

    globals.selected_class = "Guerreiro"
    player.reset_for_run()
    var doomed = _enemy(Vector3(4, 0, 0))
    doomed.died.connect(func(_enemy_node): death_count += 1)
    doomed.take_damage(9999.0)
    doomed.take_damage(9999.0)
    _check(death_count == 1 and doomed.is_dead, "Enemy death emits exactly once", death_count)
    var guardian = _enemy(Vector3(0, 0, -10), "guardian")
    guardian.hp = guardian.max_hp * 0.49
    guardian._physics_process(0.016)
    _check(guardian.phase == 2, "Guardian transitions below50%HP", guardian.phase)
    guardian._target = player
    guardian._attack_index = 2
    guardian.attack_cooldown = 0.0
    guardian.state = "chase"
    guardian._think(0.016)
    _check(guardian._attack_pattern == "meteors" and guardian.state == "windup", "Guardian phase2 telegraphs meteor pattern", guardian._attack_pattern)
    var sentinel = _enemy(Vector3(0, 0, -2), "sentinel")
    sentinel._target = player
    sentinel.attack_cooldown = 0.0
    sentinel._think(0.016)
    _check(sentinel.state == "windup" and sentinel._state_timer > 0.4, "Sentinel has measurable pre-attack warning", sentinel._state_timer)
    var architect = _enemy(Vector3(10, 0, 0), "architect")
    architect._target = player
    architect._begin_attack("beam")
    _check(architect.state == "windup" and architect._state_timer >= 1.0, "Architect beam has1s telegraph", architect._state_timer)

    var failed := results.filter(func(entry): return not entry.passed).size()
    var file := FileAccess.open(OS.get_environment("ANDARILHO_TEST_OUT").path_join("results.json"), FileAccess.WRITE)
    file.store_string(JSON.stringify({"passed": results.size() - failed, "failed": failed, "tests": results, "classes": class_results}, "\t"))
    file.close()
    print("COMBAT_CONTRACT_RESULTS passed=%d failed=%d" % [results.size() - failed, failed])
    arena.queue_free()
    await process_frame
    quit(0 if failed == 0 else 1)


func _test_environment_safe() -> bool:
    var output := OS.get_environment("ANDARILHO_TEST_OUT")
    var isolated := OS.get_environment("XDG_DATA_HOME").trim_suffix("/")
    if output.is_empty() or isolated.is_empty() or not OS.get_user_data_dir().begins_with(isolated + "/"):
        push_error("Execute pelo runner tests/run_checks.py: os testes exigem saída e perfil isolados.")
        return false
    return true

