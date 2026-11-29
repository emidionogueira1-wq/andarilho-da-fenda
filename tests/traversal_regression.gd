extends SceneTree
## Physical route checks use the actual controller and world colliders.
var world: Node
var checks := 0
var failures: Array[String] = []

func _initialize() -> void:
    call_deferred("_run")

func verify(condition: bool, label: String) -> void:
    checks += 1
    if not condition:
        failures.append(label)
        push_error("TRAVERSAL FAIL: " + label + " at " + str(world.player.global_position))

func frames(count: int) -> void:
    for i in range(count):
        await physics_frame

func walk(action: String, count: int) -> void:
    Input.action_press(action)
    await frames(count)
    Input.action_release(action)
    await frames(10)

func _run() -> void:
    if not _test_environment_safe():
        quit(2)
        return
    var globals = root.get_node("Globals")
    globals.run = globals._default_run()
    globals.profile = globals._default_profile()
    globals.selected_class = "Guerreiro"
    world = load("res://scenes/overworld/test_world.tscn").instantiate()
    root.add_child(world)
    await process_frame
    world._begin_journey()
    world.player.spring_arm.rotation.y = 0.0
    for biome in range(4):
        if biome > 0:
            world._load_biome(biome)
        world.cleared_rooms = {"hall":true,"west":true,"east":true,"boss":true}
        world.player.global_position = Vector3(18,0.2,13)
        world.player.velocity = Vector3.ZERO
        await frames(10)
        await walk("move_forward",150)
        var h: float = world.BIOMES[biome].elevation
        verify(world.player.global_position.z < 0.0 and absf(world.player.global_position.y-h) < 0.3,"Escadaria permite acesso ao piso elevado no bioma%d" % (biome+1))
        world.player.clear_ladder()
        world.player.global_position = Vector3(31.65,0.2,-7)
        world.player.velocity = Vector3.ZERO
        await frames(12)
        await walk("move_forward",120)
        verify(world.player.global_position.y >= h-0.2 and world.player.global_position.x < 31.0,"Escada vertical permite desembarque no bioma%d" % (biome+1))
        world.player.clear_ladder()
        world.player.global_position = Vector3(0,0.2,-20)
        world.player.velocity = Vector3.ZERO
        await frames(10)
        await walk("move_forward",80)
        verify(world.player.global_position.z > -25.0,"Portão bloqueia travessia sem chave no bioma%d" % (biome+1))
        world._try_collect_key()
        await frames(3)
        await walk("move_forward",110)
        verify(world.player.global_position.z < -30.0,"Portão aberto permite travessia no bioma%d" % (biome+1))
        if biome == 3:
            verify(world.player.global_position.y > 2.8,"Escadaria final alcança arena do Trono")
    var report := FileAccess.open(OS.get_environment("ANDARILHO_TEST_OUT").path_join("results.json"),FileAccess.WRITE)
    report.store_string(JSON.stringify({"passed":checks-failures.size(),"failed":failures.size(),"failures":failures},"  "))
    report.close()
    print("TRAVERSAL_REGRESSION: %d/%d passaram" % [checks-failures.size(),checks])
    world.queue_free()
    await process_frame
    await process_frame
    quit(0 if failures.is_empty() else 1)

func _test_environment_safe() -> bool:
    var output := OS.get_environment("ANDARILHO_TEST_OUT")
    var isolated := OS.get_environment("XDG_DATA_HOME").trim_suffix("/")
    if output.is_empty() or isolated.is_empty() or not OS.get_user_data_dir().begins_with(isolated + "/"):
        push_error("Execute pelo runner tests/run_checks.py: os testes exigem saída e perfil isolados.")
        return false
    return true

