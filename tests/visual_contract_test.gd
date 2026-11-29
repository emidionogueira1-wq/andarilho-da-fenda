extends SceneTree
var ActorVisual: Script
const Enemy = preload("res://scripts/enemy.gd")
const CLIPS := ["attack_01", "attack_02", "attack_03", "block", "bow_shot", "cast", "dash", "death", "hit", "idle", "jump", "ladder", "parry", "plunge", "run"]
const EQUIPMENT := {"Guerreiro":["sword"], "Tanque":["mace","shield"], "Arqueiro":["bow"], "Mago":["staff"], "Bruxo":["chains","grimoire"], "Demônio":["claws_l","claws_r"]}
class ActorFixture extends CharacterBody3D:
	var is_blocking := false
	var is_climbing := false
	var state := "idle"
	func set_blocking(value: bool) -> void:
		is_blocking = value


var checks: Array[Dictionary] = []
var inventory: Dictionary = {}
var arena: Node3D
func _initialize() -> void:
	call_deferred("_run")
func check(condition: bool, label: String, value: Variant = null) -> void:
	checks.append({"passed":condition, "label":label, "value":value})
	print(("PASS " if condition else "FAIL ") + label + " " + str(value))
func equipment(v: Node) -> Array[String]:
	var result: Array[String] = []
	for mesh in v._model.find_children("*","MeshInstance3D",true,false):
		var name: String = str(mesh.name).to_lower()
		if ("weapon_" in name or "equipment_" in name) and mesh.visible:
			result.append(name)
	result.sort()
	return result
func equipment_matches(v: Node, tokens: Array) -> bool:
	var actual := equipment(v)
	if actual.size() != tokens.size():
		return false
	for token in tokens:
		if not actual.any(func(item):return str(token) in str(item)):
			return false
	return true
func palette_matches(v: Node, palette: Dictionary) -> bool:
	var found := {"cloth":false,"hair":false,"rune":false}
	for item in v._materials:
		var name: String = str(item.name).to_lower()
		var slot := ""
		if "cloth_primary" in name: slot = "cloth"
		elif "hair" in name and "shadow" not in name and "highlight" not in name: slot = "hair"
		elif "rune" in name: slot = "rune"
		if slot != "":
			var actual: Color = item.material.get_shader_parameter("base_color")
			if not actual.is_equal_approx(palette[slot]):
				return false
			found[slot] = true
	return bool(found.cloth) and bool(found.hair) and bool(found.rune)
func _run() -> void:
	if not _test_environment_safe():
		quit(2)
		return
	ActorVisual = load("res://scripts/visuals/actor_visual.gd")
	var globals := root.get_node("Globals")
	globals.set_process(false)
	arena = Node3D.new()
	root.add_child(arena)
	var fixture := ActorFixture.new()
	arena.add_child(fixture)
	var visual = ActorVisual.new()
	visual.set_appearance("Masculino",0)
	fixture.add_child(visual)
	await process_frame
	for gender in ["Masculino","Feminino"]:
		visual.set_appearance(gender,0)
		await process_frame
		var actual_clips: Array[String] = []
		var all_clips := true
		var loops_ok := true
		for clip in CLIPS:
			var resolved: StringName = visual._clip(clip)
			all_clips = all_clips and resolved != &""
			if resolved != &"":
				actual_clips.append(str(resolved))
				var loop: int = visual._anim.get_animation(resolved).loop_mode
				loops_ok = loops_ok and loop == (Animation.LOOP_LINEAR if clip in ["idle","run","block","ladder"] else Animation.LOOP_NONE)
		inventory[gender] = {"path":visual._loaded_path,"clips":actual_clips,"classes":{}}
		check(all_clips and actual_clips.size() == 15, gender + ": fifteen imported animation clips", actual_clips)
		check(loops_ok, gender + ": only idle/run/block/ladder loop")
		var playable := true
		var animation_root: Node = visual._anim.get_node(visual._anim.root_node)
		for short_clip in CLIPS:
			var clip_name: StringName = visual._clip(short_clip)
			var animation: Animation = visual._anim.get_animation(clip_name)
			playable = playable and animation.length > 0.0 and animation.get_track_count() > 0
			for track in animation.get_track_count():
				var track_path: NodePath = animation.track_get_path(track)
				var node_path := NodePath(track_path.get_concatenated_names())
				var target_node: Node = animation_root if node_path.is_empty() else animation_root.get_node_or_null(node_path)
				playable = playable and target_node != null
				if target_node is Skeleton3D and track_path.get_subname_count() > 0:
					playable = playable and target_node.find_bone(str(track_path.get_subname(0))) >= 0
			visual._anim.speed_scale = 1.0
			visual._anim.play(clip_name)
			visual._anim.advance(minf(0.2,animation.length*0.25))
		check(playable, gender + ": all fifteen clips resolve their node/bone tracks and play")
		var all_equipment := true
		var class_actions := true
		for class_key in EQUIPMENT:
			visual.set_class(class_key)
			all_equipment = all_equipment and equipment_matches(visual,EQUIPMENT[class_key])
			inventory[gender].classes[class_key] = equipment(visual)
			visual.play_action("reset")
			visual.play_action("attack_1")
			var expected := "bow_shot" if class_key == "Arqueiro" else ("cast" if class_key in ["Mago","Bruxo"] else "attack_01")
			class_actions = class_actions and visual._anim.current_animation == visual._clip(expected)
			class_actions = class_actions and visual._anim.current_animation_position < visual._anim.current_animation_length
			visual.play_action("power")
			expected = "bow_shot" if class_key == "Arqueiro" else ("cast" if class_key in ["Mago","Bruxo"] else "attack_03")
			class_actions = class_actions and visual._anim.current_animation == visual._clip(expected)
			class_actions = class_actions and visual._anim.current_animation_position < visual._anim.current_animation_length
		check(all_equipment, gender + ": six exact equipment sets", inventory[gender].classes)
		check(class_actions, gender + ": six class attack/power mappings stay within clip duration")
		var palettes_ok := true
		for index in range(3):
			visual.set_appearance(gender,index)
			palettes_ok = palettes_ok and palette_matches(visual,globals.palettes_data[index])
		check(palettes_ok, gender + ": three palettes reach cloth, hair and rune shaders")
	visual.set_class("Tanque")
	visual.play_action("reset")
	fixture.is_blocking = true
	visual.play_action("block")
	visual._anim.advance(0.2)
	var block_position: float = visual._anim.current_animation_position
	visual.set_locomotion(0.0,true)
	check(visual._anim.current_animation == visual._clip("block") and is_equal_approx(visual._anim.current_animation_position,block_position), "Held block loops without restarting each locomotion update", block_position)
	fixture.is_blocking = false
	visual._locked_until = 0.0
	visual.set_locomotion(0.0,true)
	check(visual._anim.current_animation == visual._clip("idle"), "Releasing block restores idle")
	fixture.is_climbing = true
	fixture.velocity.y = 2.8
	visual.play_action("climb")
	visual._anim.advance(0.2)
	var ladder_position: float = visual._anim.current_animation_position
	visual.play_action("climb")
	check(equipment(visual).is_empty() and is_equal_approx(visual._anim.current_animation_position,ladder_position), "Ladder hides both tank weapons and preserves loop position", ladder_position)
	fixture.velocity.y = 0.0
	visual.play_action("climb")
	var stopped_position: float = visual._anim.current_animation_position
	visual._anim.advance(0.2)
	check(is_zero_approx(visual._anim.speed_scale) and is_equal_approx(stopped_position,visual._anim.current_animation_position), "Stationary ladder freezes the climbing pose")
	fixture.velocity.y = 2.8
	visual.play_action("climb")
	visual.set_locomotion(0.0,false)
	check(visual._climbing_visual and equipment(visual).is_empty() and visual._anim.current_animation == visual._clip("ladder"), "Climbing state survives a locomotion refresh")
	fixture.is_climbing = false
	visual._locked_until = 0.0
	visual.set_locomotion(0.0,true)
	check(equipment_matches(visual,EQUIPMENT.Tanque) and is_equal_approx(visual._anim.speed_scale,1.0), "Leaving ladder restores the exact equipment and playback speed")
	visual.play_action("death")
	visual.set_locomotion(8.0,true)
	check(visual._dead and visual._anim.current_animation == visual._clip("death"), "Death resists locomotion replacement")
	visual.set_appearance("Masculino",0)
	visual.set_locomotion(6.0,true)
	check(not visual._dead and is_finite(visual._locked_until) and visual._anim.current_animation == visual._clip("run"), "Model replacement clears stale death animation lock", visual._locked_until)
	visual.play_action("death")
	visual.play_action("reset")
	check(not visual._dead and equipment_matches(visual,EQUIPMENT.Tanque) and visual._anim.current_animation == visual._clip("idle"), "Reset restores an actor after death")

	var fallback_inventory := {}
	for archetype in ["sentinel","archer","veteran","guardian","architect"]:
		var enemy = Enemy.new()
		enemy.setup_archetype(archetype)
		arena.add_child(enemy)
		enemy.set_physics_process(false)
		var enemy_visual = enemy.visuals
		var model_ok: bool = enemy_visual._loaded_path.ends_with("enemy_"+archetype+".glb") and not equipment(enemy_visual).is_empty()
		enemy_visual.play_action("attack_3")
		var fallback_ok: bool = enemy_visual._anim.current_animation == enemy_visual._clip("attack_01")
		enemy.state = "windup"
		enemy_visual.play_action("windup")
		enemy_visual.set_locomotion(0.0,true)
		var held_clip: StringName = enemy_visual._clip("block")
		if held_clip == &"": held_clip = enemy_visual._clip("idle")
		var windup_ok: bool = enemy_visual._anim.current_animation == held_clip
		fallback_inventory[archetype] = {"path":enemy_visual._loaded_path,"equipment":equipment(enemy_visual),"windup":str(enemy_visual._anim.current_animation)}
		check(model_ok and fallback_ok and windup_ok, "Enemy model/equipment/fallback/windup: "+archetype, fallback_inventory[archetype])
		enemy.queue_free()
	var legacy_script := GDScript.new()
	legacy_script.source_code = 'extends "res://scripts/visuals/actor_visual.gd"\nfunc _model_path() -> String:\n\treturn "res://assets/models/elfo_eclipse.glb"\n'
	legacy_script.reload()
	var legacy = legacy_script.new()
	legacy.set_class("Mago")
	fixture.add_child(legacy)
	await process_frame
	check(equipment_matches(legacy,["sword"]), "Older pilot retains fallback sword when staff is absent", equipment(legacy))
	legacy.queue_free()
	await process_frame
	var failed := checks.filter(func(result):return not result.passed).size()
	var file := FileAccess.open(OS.get_environment("ANDARILHO_TEST_OUT").path_join("results.json"),FileAccess.WRITE)
	file.store_string(JSON.stringify({"passed":checks.size()-failed,"failed":failed,"checks":checks,"heroes":inventory,"enemies":fallback_inventory},"\t"))
	file.close()
	print("VISUAL_RESULTS passed=%d failed=%d" % [checks.size()-failed,failed])
	arena.queue_free()
	await process_frame
	quit(0 if failed == 0 else 1)


func _test_environment_safe() -> bool:
	var output := OS.get_environment("ANDARILHO_TEST_OUT").trim_suffix("/")
	var isolated := OS.get_environment("XDG_DATA_HOME").trim_suffix("/")
	if output.is_empty() or isolated.is_empty() or not isolated.begins_with(output + "/") or not OS.get_user_data_dir().begins_with(isolated + "/"):
		push_error("Execute pelo runner tests/run_checks.py: este teste exige saída e perfil isolados.")
		return false
	return true
