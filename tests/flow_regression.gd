extends SceneTree
## Run with isolated XDG_DATA_HOME; this exercises state transitions, not combat skill.
var checks := 0
var failures: Array[String] = []
var world: Node
var globals: Node

func _initialize() -> void:
    call_deferred("_run")

func verify(condition: bool, label: String) -> void:
    checks += 1
    if not condition:
        failures.append(label)
        push_error("FLOW FAIL: " + label)

func settle() -> void:
    await process_frame
    await process_frame

func kill_room(id: String) -> void:
    if world.encounter_nodes.has(id):
        for actor in world.encounter_nodes[id].get_children():
            if actor is CharacterBody3D and not actor.is_dead:
                actor.take_damage(100000.0,Vector3.INF,"normal")
    await settle()
    if world.ui.mode == "blessing":
        world._on_blessing_selected(str(world.blessing_options[0]))
    await settle()

func _run() -> void:
    if not _test_environment_safe():
        quit(2)
        return
    globals = root.get_node("Globals")
    globals.run = globals._default_run()
    globals.profile = globals._default_profile()
    var scene = load("res://scenes/overworld/test_world.tscn")
    world = scene.instantiate()
    root.add_child(world)
    await settle()
    verify(paused and world.ui.mode == "menu","Menu inicial pausa o jogo")
    verify(world.player.process_mode == Node.PROCESS_MODE_PAUSABLE,"Player respeita pausa")
    verify(world.content_root.process_mode == Node.PROCESS_MODE_PAUSABLE,"Inimigos respeitam pausa")
    world._on_appearance_requested("Mago","Feminino",2)
    verify(world.ui.mode.is_empty() and not paused,"Escolha de classe fecha o menu")
    verify(globals.selected_class == "Mago" and globals.selected_gender == "Feminino" and globals.selected_palette == 2,"Aparência e classe aplicadas")
    world._begin_journey()
    world.player.set_physics_process(false)
    await settle()
    verify(world.state == "dungeon" and world.biome_index == 0,"Primeiro bioma inicia")
    verify(is_instance_valid(world.boss_gate),"Portão nasce bloqueado")
    world._try_collect_key()
    verify(not world.has_boss_key,"Chave exige vitória na Ala Oeste")
    world._on_appearance_requested("Tanque","Masculino",0)
    verify(globals.selected_class == "Mago","Classe não muda dentro da incursão")
    world._activate_encounter("hall",world.generation)
    var hall: Node = world.encounter_nodes.hall
    hall.get_child(0).take_damage(100000.0)
    hall.get_child(1).take_damage(17.0)
    var expected_hp: float = hall.get_child(1).hp
    var expected_essence: int = globals.run.essence
    world._save_checkpoint()
    var checkpoint: Dictionary = globals.get_resume_checkpoint()
    verify(checkpoint.encounters.hall.size() == 1,"Checkpoint registra somente inimigo vivo")
    world._load_biome(0,checkpoint)
    await settle()
    verify(world.encounter_nodes.hall.get_child_count() == 1,"Retomada não revive inimigo recompensado")
    verify(is_equal_approx(world.encounter_nodes.hall.get_child(0).hp,expected_hp),"Retomada preserva dano do inimigo")
    verify(int(globals.run.essence) == expected_essence,"Retomada não duplica essência")
    await kill_room("hall")
    verify(world.cleared_rooms.has("hall") and globals.run.blessings.size() == 1,"Sala oferece e aplica uma bênção")
    var boon_count: int = globals.run.blessings.size()
    world._complete_encounter("hall",world.generation)
    await settle()
    verify(globals.run.blessings.size() == boon_count and world.pending_blessings.is_empty(),"Sala concluída não concede outra bênção")
    world._activate_encounter("west",world.generation)
    await kill_room("west")
    world._try_collect_key()
    verify(world.has_boss_key and not is_instance_valid(world.boss_gate),"Chave abre portão")
    world.player.hp -= 50.0
    world._try_heal_crystal()
    verify(world.crystal_used and is_equal_approx(world.player.hp,world.player.max_hp),"Cristal cura até o máximo e é consumido")
    world.player.hp -= 10.0
    var post_crystal: float = world.player.hp
    world._try_heal_crystal()
    verify(world.player.hp == post_crystal,"Cristal não pode ser reutilizado")
    world._enter_architect_trial()
    verify(world.state == "trial" and world.trial_built,"Arquiteto tem arena separada")
    await kill_room("architect")
    verify(world.trial_defeated and not world.trial_claimed,"Vitória do Arquiteto gera recompensa para coleta")
    world.player.global_position = Vector3(110,0.6,0)
    for i in range(5):
        await physics_frame
    await settle()
    verify(world.trial_claimed and world.player.has_architect_artifact and world.state == "dungeon","Artefato é coletado e jogador retorna")
    var artifact_max: float = world.player.max_hp
    world._enter_architect_trial()
    verify(world.state == "dungeon" and world.player.max_hp == artifact_max,"Arquiteto só concede artefato uma vez")
    world._activate_encounter("boss",world.generation)
    await kill_room("boss")
    verify(world.boss_defeated and world.exit_portal_active,"Chefe abre portal sem depender de inimigos opcionais")
    for next_index in range(1,4):
        world._advance_biome()
        verify(world.biome_index == next_index and not world.has_boss_key and not world.boss_defeated,"Bioma %d reinicia objetivos locais" % (next_index+1))
        verify(world.player.has_architect_artifact and globals.run.blessings.size() >= 2,"Progresso temporário atravessa biomas")
        world._activate_encounter("west",world.generation)
        await kill_room("west")
        world._try_collect_key()
        world._activate_encounter("boss",world.generation)
        await kill_room("boss")
    var expected_bank: int = globals.run.essence
    world._advance_biome()
    verify(world.state == "hub" and not globals.run.active,"Vitória encerra incursão e retorna ao Santuário")
    verify(int(globals.profile.essence) == expected_bank and int(globals.profile.clears) == 1,"Vitória preserva100% e registra conclusão")
    verify(bool(globals.profile.corruption_unlocked),"Vitória libera Corrupção")
    verify(not world.player.has_architect_artifact and world.player.blessings.is_empty(),"Vitória limpa modificadores temporários")
    world._close_menu()
    world._begin_journey()
    globals.add_essence(100)
    world.player.apply_blessing("lifesteal")
    var before_bank: int = globals.profile.essence
    world._finish_run(false)
    verify(world.state == "hub" and not globals.run.active,"Derrota encerra a incursão")
    verify(int(globals.profile.essence)-before_bank == 60,"Derrota preserva60%")
    verify(world.player.blessings.is_empty() and globals.get_resume_checkpoint().is_empty(),"Derrota remove bênçãos e checkpoint")
    world._close_menu()
    world._begin_journey()
    globals.add_essence(50)
    var before_abandon: int = globals.profile.essence
    world._build_hub()
    world._abandon_journey()
    verify(not globals.run.active and world.state == "hub" and int(globals.profile.essence)-before_abandon == 30,"Incursão salva pode ser encerrada do Santuário sem bloquear troca de classe")
    world._on_audio_requested("music",0.2)
    world._on_audio_requested("sfx",0.7)
    verify(is_equal_approx(db_to_linear(AudioServer.get_bus_volume_db(AudioServer.get_bus_index("Music"))),0.2),"Volume de música independente")
    verify(is_equal_approx(db_to_linear(AudioServer.get_bus_volume_db(AudioServer.get_bus_index("SFX"))),0.7),"Volume de efeitos independente")
    var report := FileAccess.open(OS.get_environment("ANDARILHO_TEST_OUT").path_join("results.json"),FileAccess.WRITE)
    report.store_string(JSON.stringify({"passed":checks-failures.size(),"failed":failures.size(),"failures":failures},"  "))
    report.close()
    print("FLOW_REGRESSION: %d/%d passaram" % [checks-failures.size(),checks])
    paused = false
    world.queue_free()
    await settle()
    quit(0 if failures.is_empty() else 1)

func _test_environment_safe() -> bool:
    var output := OS.get_environment("ANDARILHO_TEST_OUT")
    var isolated := OS.get_environment("XDG_DATA_HOME").trim_suffix("/")
    if output.is_empty() or isolated.is_empty() or not OS.get_user_data_dir().begins_with(isolated + "/"):
        push_error("Execute pelo runner tests/run_checks.py: os testes exigem saída e perfil isolados.")
        return false
    return true

