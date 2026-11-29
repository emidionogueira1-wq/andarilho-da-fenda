extends Node3D

const EnemyScript = preload("res://scripts/enemy.gd")
const RuinBuilder = preload("res://scripts/world/ruin_builder.gd")
const RiftUI = preload("res://scripts/ui/rift_ui.gd")
const RiftAudio = preload("res://scripts/world/rift_audio.gd")
const RiftLore = preload("res://scripts/world/rift_lore.gd")
const BIOMES := [
    {"name":"Santuário Corrompido", "stone":Color("344957"), "rune":Color("5eead4"), "sky":Color("17222f"), "boss":"Guardião Rúnico Corrompido", "elevation":3.2, "boss_y":0.0},
    {"name":"Forjas de Obsidiana", "stone":Color("38343d"), "rune":Color("ff9956"), "sky":Color("271c24"), "boss":"Carrasco das Forjas", "elevation":2.6, "boss_y":0.0},
    {"name":"Cripta dos Ecos", "stone":Color("3a3c58"), "rune":Color("a99bff"), "sky":Color("161b34"), "boss":"Arauto dos Ecos", "elevation":4.5, "boss_y":0.0},
    {"name":"Trono da Fenda", "stone":Color("42334c"), "rune":Color("f3bf73"), "sky":Color("27172b"), "boss":"Soberano da Fenda", "elevation":3.7, "boss_y":3.0}
]
const BLESSINGS := {
    "explosive_dash":{"name":"Passo explosivo", "description":"A esquiva deixa uma explosão rúnica que fere inimigos próximos."},
    "ricochet":{"name":"Ecos da flecha", "description":"Os projéteis alcançam alvos adicionais por ricochete."},
    "parry_lightning":{"name":"Resposta astral", "description":"Aparar no instante certo dispara um raio contra o atacante."},
    "shadow_bleed":{"name":"Ruptura sombria", "description":"Seus golpes aplicam corrupção e dano contínuo."},
    "lifesteal":{"name":"Sangue da Fenda", "description":"Acertar inimigos recupera uma pequena parcela de vida."},
    "double_cast":{"name":"Conjuração gêmea", "description":"O poder da classe recebe uma conjuração adicional."},
    "vigor":{"name":"Vigor ancestral", "description":"Fortalece a vida máxima durante esta incursão."},
    "fury_flow":{"name":"Fúria desperta", "description":"A barra de Fúria ganha energia mais rapidamente."},
    "fleetfoot":{"name":"Passo etéreo", "description":"Aprimora mobilidade e recuperação da esquiva."},
    "arcane_reach":{"name":"Alcance astral", "description":"Amplia o alcance dos ataques e poderes."},
    "shield_echo":{"name":"Eco do escudo", "description":"A defesa bem executada cria uma resposta protetora."},
    "frost_bite":{"name":"Frio do vazio", "description":"Os golpes retardam os inimigos atingidos."}
}
const CONSUMABLE_BLESSINGS := {
    "restoration":{"name":"Alento do Santuário", "description":"Recupera 40% da vida máxima e uma carga de frasco."},
    "essence_gift":{"name":"Memória cristalizada", "description":"Receba 45 Essências da Fenda nesta incursão."},
    "shadow_well":{"name":"Fonte astral", "description":"Recupera a energia da Sombra e acrescenta 35 de Fúria."}
}

@onready var player: CharacterBody3D = $Player
@onready var world_env: WorldEnvironment = $WorldEnvironment
var ui: CanvasLayer
var sound: Node
var content_root: Node3D
var builder: RefCounted
var boss_gate: StaticBody3D
var gate_visual: Node3D
var key_node: Node3D
var crystal_node: Node3D
var trial_root: Node3D
var state := "hub"
var biome_index := 0
var run_seed := 1
var generation := 0
var has_boss_key := false
var in_dungeon := false
var exit_portal_active := false
var enemies_remaining := 0
var trial_built := false
var trial_defeated := false
var trial_claimed := false
var crystal_used := false
var boss_defeated := false
var started_rooms: Dictionary = {}
var cleared_rooms: Dictionary = {}
var alive_by_room: Dictionary = {}
var encounter_nodes: Dictionary = {}
var _restored_encounters: Dictionary = {}
var pending_blessings: Array = []
var blessing_options: Array = []
var main_return_position := Vector3(-27, 0.5, -13)
var last_safe_position := Vector3(0, 0.5, 33)
var _props: Dictionary = {}
var _player_stats: Dictionary = {}
var _transitioning := false
var _ending_run := false
var _portal_grace := 0.0
var _checkpoint_timer := 0.0
var _hud_timer := 0.0
var _elapsed := 0.0
var _trap_time := 0.0
var _hazards: Array = []
var _previous_hp := 0.0
var _dialogue_queue: Array[String] = []
var _active_dialogue := ""
var _dialogue_time := 0.0
var _welcome_queued := false

func _ready() -> void:
    process_mode = Node.PROCESS_MODE_ALWAYS
    player.process_mode = Node.PROCESS_MODE_PAUSABLE
    for name_value in ["Ground", "RuinsPillar1", "RuinsPillar2", "PortalArch", "CanvasLayer"]:
        var old := get_node_or_null(name_value)
        if old:
            remove_child(old)
            old.queue_free()
    for item in player.get_property_list():
        _props[str(item.name)] = true
    ui = RiftUI.new()
    add_child(ui)
    ui.appearance_requested.connect(_on_appearance_requested)
    ui.start_requested.connect(_begin_journey)
    ui.resume_requested.connect(_resume_journey)
    ui.abandon_requested.connect(_abandon_journey)
    ui.close_requested.connect(_close_menu)
    ui.blessing_requested.connect(_on_blessing_selected)
    ui.upgrade_requested.connect(_on_upgrade_requested)
    ui.amulet_requested.connect(_on_amulet_requested)
    ui.corruption_requested.connect(_on_corruption_requested)
    ui.audio_requested.connect(_on_audio_requested)
    sound = RiftAudio.new()
    add_child(sound)
    player.hp_changed.connect(_on_hp_changed)
    player.player_died.connect(_on_player_died)
    if player.has_signal("combat_state_changed"):
        player.combat_state_changed.connect(_on_combat_state_changed)
    if player.has_signal("combat_event"):
        player.combat_event.connect(func(message: String, _color: Color):
            if state in ["dungeon","trial"] and is_instance_valid(ui):
                ui.notify(message,1.7)
                sound.play_cue("parry")
        )
    _build_hub()
    _open_menu("personagem")
    Globals.persistence_error.connect(func(message: String): ui.notify("Aviso de salvamento: " + message,10.0))
    if not Globals.last_save_ok:
        ui.notify("Não foi possível salvar o progresso neste navegador ou dispositivo.",10.0)

func _input(event: InputEvent) -> void:
    var user_gesture := (event is InputEventKey or event is InputEventMouseButton or event is InputEventJoypadButton) and event.is_pressed()
    if user_gesture and is_instance_valid(sound):
        sound.unlock_from_interaction()
        if state == "hub" and not _welcome_queued:
            _welcome_queued = true
            _queue_dialogue("sanctuary")
    if event.is_action_pressed("menu") and not event.is_echo():
        if ui.mode == "blessing":
            get_viewport().set_input_as_handled()
            return
        if ui.mode.is_empty():
            _open_menu("personagem" if state == "hub" else "audio")
        else:
            _close_menu()
        get_viewport().set_input_as_handled()
    elif event.is_action_pressed("ui_cancel") and not ui.mode.is_empty():
        if ui.mode != "blessing":
            _close_menu()
        get_viewport().set_input_as_handled()
    elif event.is_action_pressed("interact") and not get_tree().paused:
        if state == "hub":
            if player.global_position.distance_to(Vector3(-6, 0, 1)) < 4.0:
                _open_menu("altar")
            elif player.global_position.distance_to(Vector3(6, 0, 1)) < 4.0:
                _open_menu("amuletos")
            elif player.global_position.distance_to(Vector3(0, 0, -17)) < 5.0:
                _begin_journey()
        elif state == "dungeon":
            _check_collectibles()
        get_viewport().set_input_as_handled()

func _process(delta: float) -> void:
    _update_dialogue(delta)
    _hud_timer += delta
    if _hud_timer >= 0.1:
        _hud_timer = 0.0
        _refresh_hud()
    if get_tree().paused:
        return
    _elapsed += delta
    _portal_grace = maxf(0.0, _portal_grace - delta)
    for flame in get_tree().get_nodes_in_group("world_flames"):
        if is_instance_valid(flame):
            flame.scale.y = 0.93 + sin(_elapsed * 7.0 + flame.position.x) * 0.08
    if state in ["dungeon", "trial"]:
        _checkpoint_timer += delta
        if _checkpoint_timer >= 12.0:
            _checkpoint_timer = 0.0
            _save_checkpoint()
        _update_hazards(delta)
        if state == "dungeon":
            _check_collectibles()
        if player.global_position.y < -8.0:
            player.take_damage(18.0, Vector3.INF, "hazard")
            player.global_position = last_safe_position
            player.velocity = Vector3.ZERO
    elif player.global_position.y < -8.0:
        player.global_position = Vector3(0, 1, 7)
        player.velocity = Vector3.ZERO

func _clear_world() -> void:
    _reset_dialogue()
    if player.has_method("cancel_actions"):
        player.cancel_actions()
    generation += 1
    if is_instance_valid(content_root):
        remove_child(content_root)
        content_root.queue_free()
    content_root = Node3D.new()
    content_root.name = "WorldContent"
    content_root.process_mode = Node.PROCESS_MODE_PAUSABLE
    add_child(content_root)
    _hazards.clear()
    encounter_nodes.clear()
    alive_by_room.clear()
    boss_gate = null
    gate_visual = null
    key_node = null
    crystal_node = null
    trial_root = null
    trial_built = false
    enemies_remaining = 0

func _build_hub() -> void:
    _clear_world()
    state = "hub"
    in_dungeon = false
    exit_portal_active = false
    _portal_grace = 1.0
    _transitioning = false
    builder = RuinBuilder.new(content_root, Color("526875"), Color("5eead4"), 18)
    builder.floor_rect(Vector3.ZERO, Vector2(38, 44), Color("52665e"))
    builder.floor_rect(Vector3(0, 0.015, -5), Vector2(10, 26), Color("66737b"))
    for pos in [Vector3(-13,0,-14), Vector3(13,0,-14), Vector3(-16,0,5), Vector3(16,0,5), Vector3(-12,0,15), Vector3(12,0,15)]:
        builder.pillar(pos, 4.5 if pos.z > 0 else 7.0, pos.z > 0)
    builder.arch(Vector3(0,0,-18), 9, 8)
    builder.portal(Vector3(0,0,-18), Color("5eead4"), 3.0)
    _area(content_root, Vector3(0,2,-18), Vector3(5.2,5,3), _on_hub_portal)
    builder.pedestal(Vector3(-6,0,1))
    builder.crystal(Vector3(-6,1.6,1), Color("b7a0ff"), 0.75)
    builder.sign_text("ALTAR\nF / ↑", Vector3(-6,3.0,1), Color("d8c2ff"))
    builder.pedestal(Vector3(6,0,1))
    builder.crystal(Vector3(6,1.6,1), Color("edc679"), 0.65)
    builder.sign_text("AMULETOS\nF / ↑", Vector3(6,3.0,1), Color("edc679"))
    for x in [-17,17]:
        for z in [-18,-8,3,14]:
            builder.crystal(Vector3(x,0.4,z), Color("477f69"), 0.7)
    builder.torch(Vector3(-6,2.5,-8), Color("ffd393"))
    builder.torch(Vector3(6,2.5,-8), Color("ffd393"))
    _set_environment(true)
    player.reset_for_hub()
    player.global_position = Vector3(0,0.6,7)
    player.velocity = Vector3.ZERO
    _previous_hp = _player_number("hp", 110)
    _refresh_hud()

func _set_environment(hub: bool) -> void:
    var env := Environment.new()
    env.background_mode = Environment.BG_COLOR
    env.background_color = Color("7c9ba5") if hub else BIOMES[biome_index].sky
    env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
    env.ambient_light_color = Color("b4c3cc") if hub else Color("8091b2")
    env.ambient_light_energy = 0.68 if hub else 0.53
    env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
    env.fog_enabled = true
    env.fog_light_color = env.background_color
    env.fog_density = 0.009 if hub else 0.012
    world_env.environment = env
    var light := get_node_or_null("DirectionalLight3D") as DirectionalLight3D
    if light:
        light.light_color = Color("ffe1b0") if hub else Color("a4b7d9")
        light.light_energy = 1.3 if hub else 0.8
        light.rotation_degrees = Vector3(-48, -28, 0)
        light.shadow_enabled = true

func _on_hub_portal(body: Node3D) -> void:
    if body == player and state == "hub" and _portal_grace <= 0.0 and not _transitioning:
        _transitioning = true
        call_deferred("_begin_journey")

func _begin_journey() -> void:
    if state != "hub":
        return
    if not Globals.get_resume_checkpoint().is_empty():
        _resume_journey()
        return
    _close_menu()
    Globals.begin_run(int(Globals.profile.get("corruption", 0)))
    run_seed = int(Time.get_unix_time_from_system())
    trial_claimed = false
    trial_defeated = false
    player.reset_for_run()
    _load_biome(0)
    sound.play_cue("portal")
    _queue_dialogue("portal")

func _load_biome(index: int, snapshot: Dictionary = {}) -> void:
    _transitioning = true
    _clear_world()
    biome_index = clampi(index, 0, 3)
    state = "dungeon"
    in_dungeon = true
    Globals.run["biome"] = biome_index
    started_rooms.clear()
    cleared_rooms.clear()
    _restored_encounters.clear()
    pending_blessings.clear()
    blessing_options.clear()
    has_boss_key = false
    boss_defeated = false
    crystal_used = false
    exit_portal_active = false
    if not snapshot.is_empty():
        for id in snapshot.get("cleared_rooms", []):
            cleared_rooms[str(id)] = true
        has_boss_key = bool(snapshot.get("key", false))
        crystal_used = bool(snapshot.get("crystal", false))
        boss_defeated = bool(snapshot.get("boss", false))
        trial_defeated = bool(snapshot.get("trial_defeated", false))
        trial_claimed = bool(snapshot.get("trial_claimed", false))
        pending_blessings = snapshot.get("pending_blessings", []).duplicate()
        blessing_options = snapshot.get("blessing_options", []).duplicate()
        run_seed = int(snapshot.get("seed", run_seed))
        _restored_encounters = snapshot.get("encounters", {}).duplicate(true)
    var cfg: Dictionary = BIOMES[biome_index]
    builder = RuinBuilder.new(content_root, cfg.stone, cfg.rune, run_seed + biome_index * 917)
    _build_dungeon_geometry()
    _build_collectibles()
    _build_encounter_triggers()
    _set_environment(false)
    sound.set_biome(biome_index)
    player.clear_ladder()
    player.velocity = Vector3.ZERO
    player.global_position = Vector3(0,0.6,33)
    last_safe_position = player.global_position
    _portal_grace = 1.1
    _transitioning = false
    if has_boss_key:
        _open_boss_gate()
    if boss_defeated:
        _spawn_exit_portal()
    if not snapshot.is_empty() and player.has_method("apply_run_snapshot"):
        player.apply_run_snapshot(snapshot.get("player", {}))
        var pos: Array = snapshot.get("position", [0.0,0.6,33.0])
        if pos.size() == 3:
            player.global_position = Vector3(float(pos[0]),float(pos[1]),float(pos[2]))
            last_safe_position = player.global_position
        for room_id in _restored_encounters.keys():
            if str(room_id) != "architect" and not cleared_rooms.has(str(room_id)):
                _activate_encounter(str(room_id),generation)
        if str(snapshot.get("state", "dungeon")) == "trial" and not trial_claimed:
            _enter_architect_trial()
            player.global_position = Vector3(float(pos[0]),float(pos[1]),float(pos[2]))
    ui.notify(str(biome_index + 1) + " / 4 · " + str(cfg.name), 4.0)
    _save_checkpoint()
    call_deferred("_offer_next_blessing")

func _resume_journey() -> void:
    var snapshot: Dictionary = Globals.get_resume_checkpoint()
    if snapshot.is_empty():
        _begin_journey()
        return
    _close_menu()
    player.reset_for_run()
    _load_biome(int(snapshot.get("biome", Globals.run.get("biome", 0))), snapshot)
    sound.play_cue("portal")
    ui.notify("Incursão retomada. Progresso recuperado.", 4.0)
    _queue_dialogue("portal")

func _build_dungeon_geometry() -> void:
    var cfg: Dictionary = BIOMES[biome_index]
    var h := float(cfg.elevation)
    var by := float(cfg.boss_y)
    builder.floor_rect(Vector3(0,0,-5), Vector2(72,92))
    builder.wall(Vector3(-36,0,-5),92,6.5,false)
    builder.wall(Vector3(36,0,-5),92,6.5,false)
    builder.wall(Vector3(0,0,41),72,4.2)
    builder.wall(Vector3(0,0,-51),72,7.2)
    builder.wall(Vector3(-12,0,27),23,3.0,false)
    builder.wall(Vector3(12,0,27),23,3.0,false)
    builder.arch(Vector3(0,0,17),10,7)
    builder.pillar(Vector3(-6,0,12),5.2)
    builder.pillar(Vector3(6,0,12),5.2)
    builder.wall(Vector3(0,0,-3),13,2.8,true,3.0)
    builder.floor_rect(Vector3(22,h,-9),Vector2(18,20), cfg.stone.lightened(0.08))
    builder.stairs(Vector3(18,0,12),5,h,11.0)
    var bottom := Vector3(31.3,0,-7)
    var top := Vector3(30.3,h + 0.15,-7)
    builder.ladder(bottom, top)
    var ladder_area := _area(content_root, bottom + Vector3(0,h / 2,0),Vector3(2.8,h + 2,2.3), func(body: Node3D):
        if body == player:
            player.set_ladder(bottom, top)
    )
    ladder_area.add_to_group("ladders")
    ladder_area.set_meta("bottom", bottom)
    ladder_area.set_meta("top", top)
    ladder_area.body_exited.connect(func(body: Node3D):
        if body == player:
            player.clear_ladder()
    )
    builder.wall(Vector3(-21,0,-25),30,5.2)
    builder.wall(Vector3(21,0,-25),30,5.2)
    builder.arch(Vector3(0,0,-25),12,9.0)
    boss_gate = builder.collision_box(content_root,Vector3(0,2.8,-25),Vector3(11.8,5.6,0.55))
    gate_visual = Node3D.new()
    content_root.add_child(gate_visual)
    for i in range(-6,7):
        builder.box(gate_visual,Vector3(i * 0.88,2.6,-25),Vector3(0.16,5.2,0.22),Color("937449"))
    builder.box(gate_visual,Vector3(0,4.6,-25),Vector3(11.6,0.3,0.4),Color("a18453"))
    builder.floor_rect(Vector3(0,by,-42 if by > 0.0 else -40),Vector2(40,18 if by > 0.0 else 22),cfg.stone.lightened(0.04))
    if by > 0.0:
        builder.stairs(Vector3(0,0,-26),11,by,7)
    for at in [Vector3(-15,by,-35 if by > 0.0 else -31),Vector3(15,by,-35 if by > 0.0 else -31),Vector3(-15,by,-46),Vector3(15,by,-46)]:
        builder.pillar(at,7)
    builder.arch(Vector3(0,by,-48),7.5,7.2)
    for at in [Vector3(-29,2.3,10),Vector3(29,h+2.3,-3),Vector3(-15,3,-36),Vector3(15,3,-36)]:
        builder.torch(at,Color("ffb75b") if biome_index < 2 else cfg.rune)
    _hazard(Vector3(-24,0.07,6),Vector2(7,4),0.0)
    _hazard(Vector3(-24,0.07,-6),Vector2(7,4),1.5)
    if biome_index == 1:
        for x in [-9,9]:
            for z in [7,0,-7,-14]:
                builder.box(content_root,Vector3(x,0.22,z),Vector3(0.32,0.45,6),Color("8b6a51"))
        for at in [Vector3(-30,0,14),Vector3(30,0,16),Vector3(-28,0,-18)]:
            builder.pedestal(at,Color("4e3b36"))
            builder.crystal(at + Vector3(0,1.8,0),Color("ff8e52"),1.3)
        _hazard(Vector3(0,0.06,5),Vector2(10,3),2.4)
        _hazard(Vector3(0,0.06,-13),Vector2(10,3),0.6)
    elif biome_index == 2:
        builder.floor_rect(Vector3(-21,2.0,-15),Vector2(15,7),cfg.stone.lightened(0.08))
        builder.stairs(Vector3(-21,0,-5),4,2.0,6.5)
        for x in [-30,-18,18,30]:
            builder.crystal(Vector3(x,5.4,-18),cfg.rune,1.7)
        builder.wall(Vector3(-18,0,12),9,2.2,true,2.5)
        _hazard(Vector3(24,h + 0.05,-7),Vector2(8,3),1.0)
    elif biome_index == 3:
        for x in [-29,29]:
            for z in [13,1,-11,-35]:
                builder.pillar(Vector3(x,0,z),8)
        builder.pedestal(Vector3(0,by,-46),Color("775d76"))
        builder.crystal(Vector3(0,by+3,-47),Color("c084fc"),2.2)
        _hazard(Vector3(-10,by+0.05,-38),Vector2(4,11),0.2)
        _hazard(Vector3(10,by+0.05,-38),Vector2(4,11),2.0)
    else:
        for at in [Vector3(-31,0,18),Vector3(31,0,18),Vector3(-9,0,-13),Vector3(9,0,-13)]:
            builder.pillar(at,4.7,true)
        for x in [-31,31]:
            builder.crystal(Vector3(x,0.4,-17),cfg.rune,0.8)

func _build_collectibles() -> void:
    var h := float(BIOMES[biome_index].elevation)
    if not has_boss_key:
        builder.pedestal(Vector3(-25,0,-19))
        key_node = builder.key_model(Vector3(-25,1.7,-19))
        _area(content_root,Vector3(-25,1.5,-19),Vector3(3.6,3,3.6),func(body: Node3D):
            if body == player:
                _try_collect_key()
        )
    if not crystal_used:
        builder.pedestal(Vector3(26,h,-15))
        crystal_node = builder.crystal(Vector3(26,h+1.7,-15),Color("6beca6"),0.85)
        _area(content_root,Vector3(26,h+1.5,-15),Vector3(3.5,3,3.5),func(body: Node3D):
            if body == player:
                _try_heal_crystal()
        )
    if biome_index == 0:
        builder.arch(Vector3(-31,0,-15),5,5.5)
        builder.portal(Vector3(-31,0,-15),Color("a78bfa"),1.7)
        _area(content_root,Vector3(-31,1.7,-15),Vector3(3.0,3.7,2.6),func(body: Node3D):
            if body == player and state == "dungeon" and _portal_grace <= 0.0:
                if trial_claimed:
                    ui.notify("A Prova do Arquiteto já foi concluída nesta incursão.")
                elif not _transitioning:
                    _transitioning = true
                    call_deferred("_enter_architect_trial")
        )

func _build_encounter_triggers() -> void:
    for info in [["hall",Vector3(0,1,27),Vector3(21,4,19)], ["west",Vector3(-24,1,-3),Vector3(23,5,37)], ["east",Vector3(24,3,-6),Vector3(23,10,32)], ["boss",Vector3(0,3,-38),Vector3(34,12,25)]]:
        var id := str(info[0])
        _area(content_root,info[1],info[2],_on_encounter_entered.bind(id,generation))

func _on_encounter_entered(body: Node3D, id: String, token: int) -> void:
    if body == player and token == generation and state == "dungeon":
        if id != "boss" or has_boss_key:
            call_deferred("_activate_encounter",id,token)

func _activate_encounter(id: String, token: int) -> void:
    if token != generation or started_rooms.has(id) or cleared_rooms.has(id) or state != "dungeon":
        return
    if id == "boss" and not has_boss_key:
        return
    started_rooms[id] = true
    var h := float(BIOMES[biome_index].elevation)
    var by := float(BIOMES[biome_index].boss_y)
    var entries: Array = []
    match id:
        "hall": entries = [["sentinel",Vector3(-5,0.1,27)],["sentinel",Vector3(5,0.1,23)]]
        "west": entries = [["sentinel",Vector3(-23,0.1,9)],["veteran",Vector3(-28,0.1,-7)],["archer",Vector3(-20,0.1,-16)]]
        "east": entries = [["sentinel",Vector3(18,h+0.1,-6)],["archer",Vector3(27,h+0.1,-11)],["veteran",Vector3(21,h+0.1,-16)]]
        "boss": entries = [["guardian",Vector3(0,by+0.1,-40)]]
    if biome_index > 0 and id != "boss":
        entries.append(["archer" if biome_index % 2 == 0 else "veteran",Vector3(-3,0.1,22) if id == "hall" else (Vector3(-30,0.1,-1) if id == "west" else Vector3(15,h+0.1,-13))])
    _spawn_encounter(id,entries,content_root,token)
    if id == "boss":
        ui.notify(str(BIOMES[biome_index].boss),4.0)
        _queue_dialogue("guardian")
    else:
        ui.notify({"hall":"Átrio · rompa a primeira resistência", "west":"Ala Oeste · conquiste a chave", "east":"Galeria elevada · alcance os atiradores"}.get(id,"Encontro"),3.0)

func _spawn_encounter(id: String, entries: Array, parent: Node3D, token: int) -> void:
    var actors := Node3D.new()
    actors.name = "Encounter_" + id
    parent.add_child(actors)
    encounter_nodes[id] = actors
    var records: Array = []
    if _restored_encounters.has(id):
        records = _restored_encounters[id].duplicate(true)
        _restored_encounters.erase(id)
    else:
        for entry in entries:
            var at: Vector3 = entry[1]
            records.append({"archetype":str(entry[0]),"position":[at.x,at.y,at.z]})
    alive_by_room[id] = records.size()
    enemies_remaining += records.size()
    for record in records:
        var enemy: CharacterBody3D = EnemyScript.new()
        enemy.setup_archetype(str(record.get("archetype","sentinel")),biome_index,int(Globals.run.get("corruption",0)))
        enemy.set_meta("encounter_id",id)
        enemy.set_meta("boss_title",BIOMES[biome_index].boss if id == "boss" else "Arquiteto da Fenda")
        var at: Array = record.get("position",[0.0,0.1,0.0])
        enemy.position = Vector3(float(at[0]),float(at[1]),float(at[2]))
        enemy.hp = clampf(float(record.get("hp",enemy.max_hp)),0.1,enemy.max_hp)
        enemy.shield = maxf(0.0,float(record.get("shield",enemy.shield)))
        enemy.phase = int(record.get("phase",1))
        actors.add_child(enemy)
        enemy.died.connect(_on_enemy_died.bind(id,token))
    if records.is_empty():
        call_deferred("_complete_encounter",id,token)

func _on_enemy_died(enemy: Node, id: String, token: int) -> void:
    if token != generation or not alive_by_room.has(id) or bool(enemy.get_meta("reward_counted",false)):
        return
    enemy.set_meta("reward_counted",true)
    alive_by_room[id] = maxi(0,int(alive_by_room[id])-1)
    enemies_remaining = maxi(0,enemies_remaining-1)
    Globals.add_essence(25 + biome_index * 12 if id in ["boss","architect"] else 5 + biome_index * 2)
    # Commit the matching living-enemy set together with the new run currency.
    _save_checkpoint()
    sound.play_cue("enemy")
    if int(alive_by_room[id]) == 0:
        call_deferred("_complete_encounter",id,token)

func _complete_encounter(id: String, token: int) -> void:
    if token != generation or cleared_rooms.has(id):
        return
    cleared_rooms[id] = true
    if id == "boss":
        boss_defeated = true
        Globals.profile["best_biome"] = maxi(int(Globals.profile.get("best_biome",0)),biome_index+1)
        Globals.add_essence(40 + biome_index * 20)
        _spawn_exit_portal()
        ui.notify("Chefe derrotado. O Portal Dourado está aberto.",5.0)
        sound.play_cue("victory")
    elif id == "architect":
        trial_defeated = true
        _spawn_architect_artifact()
        ui.notify("A prova terminou. Recolha o Artefato do Arquiteto.",5.0)
    else:
        pending_blessings.append(id)
        ui.notify("Sala concluída · uma bênção aguarda sua escolha.")
        last_safe_position = player.global_position
        call_deferred("_offer_next_blessing")
    _save_checkpoint()

func _offer_next_blessing() -> void:
    if pending_blessings.is_empty() or not ui.mode.is_empty() or not state in ["dungeon","trial"]:
        return
    if blessing_options.is_empty():
        var pool: Array = []
        for id in BLESSINGS:
            if not Globals.has_blessing(id):
                pool.append(id)
        var rng := RandomNumberGenerator.new()
        rng.seed = run_seed + biome_index * 931 + str(pending_blessings[0]).hash()
        while blessing_options.size() < 3 and not pool.is_empty():
            var index := rng.randi_range(0,pool.size()-1)
            blessing_options.append(pool[index])
            pool.remove_at(index)
        for id in CONSUMABLE_BLESSINGS:
            if blessing_options.size() >= 3:
                break
            blessing_options.append(id)
    var options: Array = []
    for id in blessing_options:
        var data: Dictionary = Globals.BLESSING_DATA.get(id,CONSUMABLE_BLESSINGS.get(id,{})).duplicate()
        data["id"] = id
        options.append(data)
    _save_checkpoint()
    ui.show_blessings(options)
    get_tree().paused = true

func _on_blessing_selected(id: String) -> void:
    if ui.mode != "blessing" or not blessing_options.has(id):
        return
    if BLESSINGS.has(id):
        Globals.add_blessing(id)
        player.apply_blessing(id)
    else:
        match id:
            "restoration":
                player.heal(_player_number("max_hp",110) * 0.4)
                player.refill_potion(1)
            "essence_gift": Globals.add_essence(45)
            "shadow_well": player.restore_resources(100.0,35.0)
        player.refresh_combat_state()
    pending_blessings.pop_front()
    blessing_options.clear()
    ui.close()
    get_tree().paused = false
    sound.play_cue("reward")
    _save_checkpoint()
    call_deferred("_offer_next_blessing")

func _try_collect_key() -> void:
    if state != "dungeon" or has_boss_key:
        return
    if not cleared_rooms.has("west"):
        ui.notify("A chave está selada. Derrote os guardiões da Ala Oeste.")
        return
    has_boss_key = true
    if is_instance_valid(key_node):
        key_node.queue_free()
        key_node = null
    _open_boss_gate()
    sound.play_cue("reward")
    ui.notify("Chave Rúnica obtida. O portão do chefe foi aberto.",4.0)
    _queue_dialogue("key")
    _save_checkpoint()

func _open_boss_gate() -> void:
    if is_instance_valid(boss_gate):
        boss_gate.queue_free()
        boss_gate = null
    if is_instance_valid(gate_visual):
        var tween := create_tween()
        tween.tween_property(gate_visual,"position:y",6.5,0.7)
        tween.tween_callback(gate_visual.queue_free)
        gate_visual = null

func _try_heal_crystal() -> void:
    if state != "dungeon" or crystal_used or _player_number("hp",0) >= _player_number("max_hp",1):
        return
    crystal_used = true
    player.heal(65.0)
    if is_instance_valid(crystal_node):
        crystal_node.queue_free()
        crystal_node = null
    sound.play_cue("reward")
    ui.notify("Cristal consumido · 65 de vida recuperados.")
    _save_checkpoint()

func _check_collectibles() -> void:
    if not has_boss_key and cleared_rooms.has("west") and player.global_position.distance_to(Vector3(-25,0.7,-19)) < 2.4:
        _try_collect_key()
    if not crystal_used and player.global_position.distance_to(Vector3(26,float(BIOMES[biome_index].elevation)+0.7,-15)) < 2.3:
        _try_heal_crystal()
    if has_boss_key and not started_rooms.has("boss") and not boss_defeated and player.global_position.z < -28.0 and absf(player.global_position.x) < 18.0:
        call_deferred("_activate_encounter","boss",generation)

func _enter_architect_trial() -> void:
    if trial_claimed or not in_dungeon:
        _transitioning = false
        return
    state = "trial"
    if player.has_method("cancel_actions"):
        player.cancel_actions()
    _transitioning = false
    main_return_position = Vector3(-25.5,0.6,-13)
    for id in encounter_nodes:
        if id != "architect" and is_instance_valid(encounter_nodes[id]):
            encounter_nodes[id].process_mode = Node.PROCESS_MODE_DISABLED
    if not trial_built:
        trial_built = true
        trial_root = Node3D.new()
        trial_root.name = "ArchitectTrial"
        content_root.add_child(trial_root)
        var b = RuinBuilder.new(trial_root,Color("353447"),Color("a78bfa"),319)
        b.floor_rect(Vector3(110,0,0),Vector2(27,30))
        b.wall(Vector3(96.5,0,0),30,7,false)
        b.wall(Vector3(123.5,0,0),30,7,false)
        b.wall(Vector3(110,0,-15),27,8)
        b.wall(Vector3(110,0,15),27,6)
        for at in [Vector3(100,0,-10),Vector3(120,0,-10),Vector3(100,0,8),Vector3(120,0,8)]:
            b.pillar(at,7)
            b.crystal(at + Vector3(0,5.5,0.65),Color("c084fc"),0.45)
            b.pedestal(at,Color("4c455d"))
        b.arch(Vector3(110,0,-13),9,8)
        b.torch(Vector3(101,3,-5),Color("a78bfa"))
        b.torch(Vector3(119,3,-5),Color("a78bfa"))
        if trial_defeated:
            _spawn_architect_artifact()
        else:
            _spawn_encounter("architect",[["architect",Vector3(110,0.1,-4)]],trial_root,generation)
    player.clear_ladder()
    player.global_position = Vector3(110,0.6,10)
    player.velocity = Vector3.ZERO
    last_safe_position = player.global_position
    _portal_grace = 1.0
    sound.play_cue("portal")
    ui.notify("Prova do Arquiteto · sobreviva às sentenças rúnicas.",5.0)
    _queue_dialogue("architect")
    _save_checkpoint()

func _spawn_architect_artifact() -> void:
    if not is_instance_valid(trial_root) or trial_claimed or trial_root.has_meta("artifact_spawned"):
        return
    trial_root.set_meta("artifact_spawned",true)
    var b = RuinBuilder.new(trial_root,Color("454052"),Color("5eead4"),92)
    b.pedestal(Vector3(110,0,0),Color("79664a"))
    var artifact: Node3D = b.crystal(Vector3(110,1.8,0),Color("5eead4"),1.1)
    _area(trial_root,Vector3(110,1.3,0),Vector3(4,3,4),func(body: Node3D):
        if body == player and not trial_claimed:
            trial_claimed = true
            Globals.run["architect"] = true
            player.obtain_architect_artifact()
            artifact.queue_free()
            call_deferred("_leave_architect_trial")
    )

func _leave_architect_trial() -> void:
    if player.has_method("cancel_actions"):
        player.cancel_actions()
    state = "dungeon"
    player.global_position = main_return_position
    player.velocity = Vector3.ZERO
    last_safe_position = main_return_position
    _portal_grace = 2.0
    for id in encounter_nodes:
        if id != "architect" and is_instance_valid(encounter_nodes[id]):
            encounter_nodes[id].process_mode = Node.PROCESS_MODE_INHERIT
    sound.play_cue("reward")
    ui.notify("Artefato obtido · poder, alcance e proteção ampliados.",5.0)
    _queue_dialogue("artifact")
    _save_checkpoint()

func _spawn_exit_portal() -> void:
    if exit_portal_active:
        return
    exit_portal_active = true
    var pos := Vector3(0,float(BIOMES[biome_index].boss_y),-47.2)
    builder.portal(pos,Color("efcb72"),2.5)
    _area(content_root,pos + Vector3(0,2,0),Vector3(5,4.5,3),func(body: Node3D):
        if body == player and state == "dungeon" and boss_defeated and not _transitioning and _portal_grace <= 0.0:
            _transitioning = true
            call_deferred("_advance_biome")
    )

func _advance_biome() -> void:
    if not boss_defeated:
        _transitioning = false
        return
    if biome_index >= 3:
        _finish_run(true)
    else:
        player.heal(_player_number("max_hp",110) * 0.2)
        player.refill_potion(1)
        player.restore_resources(35.0,0.0)
        _load_biome(biome_index+1)
        sound.play_cue("portal")

func _on_player_died() -> void:
    if _ending_run:
        return
    if state == "hub":
        player.reset_for_hub()
        player.global_position = Vector3(0,0.6,7)
        return
    _ending_run = true
    call_deferred("_finish_run",false)

func _abandon_journey() -> void:
    if not bool(Globals.run.get("active",false)):
        return
    # A resumed run may still be presented from the preparation scene.
    if state == "hub":
        state = "dungeon"
    _finish_run(false)

func _finish_run(victory: bool) -> void:
    if state == "hub":
        return
    var previous_bank := int(Globals.profile.get("essence",0))
    Globals.end_run(victory)
    var earned := int(Globals.profile.get("essence",0)) - previous_bank
    pending_blessings.clear()
    blessing_options.clear()
    trial_claimed = false
    trial_defeated = false
    get_tree().paused = false
    ui.close()
    _build_hub()
    _ending_run = false
    sound.play_cue("victory" if victory else "death")
    var description := "Os quatro biomas foram atravessados. Um novo nível de Corrupção está disponível no altar." if victory else "A Fenda recolheu suas bênçãos temporárias. 60% das essências da incursão foram preservadas."
    ui.show_result(victory,earned,description)
    get_tree().paused = true
    _queue_dialogue("victory" if victory else "death")

func _queue_dialogue(id: String) -> void:
    if not RiftLore.LINES.has(id) or _dialogue_queue.has(id) or _active_dialogue == id:
        return
    _dialogue_queue.append(id)

func _reset_dialogue() -> void:
    _dialogue_queue.clear()
    _active_dialogue = ""
    _dialogue_time = 0.0
    if is_instance_valid(ui):
        ui.hide_dialogue()
    if is_instance_valid(sound):
        sound.stop_speech()

func _update_dialogue(delta: float) -> void:
    if not is_instance_valid(ui) or not is_instance_valid(sound) or not sound.interaction_unlocked:
        return
    if ui.mode in ["menu","blessing"]:
        if not _active_dialogue.is_empty():
            _dialogue_queue.push_front(_active_dialogue)
            _active_dialogue = ""
            _dialogue_time = 0.0
            sound.stop_speech()
            ui.hide_dialogue()
        return
    if _dialogue_time > 0.0:
        _dialogue_time -= delta
        if _dialogue_time > 0.0:
            return
        _active_dialogue = ""
        ui.hide_dialogue()
    if _dialogue_queue.is_empty():
        return
    _active_dialogue = _dialogue_queue.pop_front()
    var line: Dictionary = RiftLore.line(_active_dialogue)
    if _active_dialogue == "key" and str(Globals.selected_gender) == "Feminino":
        line.speaker = "Andarilha"
        line.pitch = 185.0
    elif _active_dialogue == "guardian":
        line.speaker = str(BIOMES[biome_index].boss)
    ui.show_dialogue(str(line.speaker),str(line.elvish),str(line.pt))
    var duration: float = sound.speak(_active_dialogue,str(line.elvish),float(line.pitch))
    _dialogue_time = maxf(4.0,duration + 1.0)

func _hazard(at: Vector3, size: Vector2, phase: float) -> void:
    var grate := Node3D.new()
    content_root.add_child(grate)
    for i in range(int(size.x / 0.45)):
        builder.box(grate,at + Vector3(-size.x/2 + i*0.45,0.08,0),Vector3(0.12,0.12,size.y),Color("453c39"))
    var glow: MeshInstance3D = builder.box(grate,at - Vector3(0,0.04,0),Vector3(size.x,0.08,size.y),Color("d85f3b"))
    glow.material_override = builder.material(Color("ea7743") if biome_index < 2 else BIOMES[biome_index].rune,1.1)
    _hazards.append({"position":at,"size":size,"phase":phase,"cooldown":0.0,"glow":glow})

func _update_hazards(delta: float) -> void:
    if state != "dungeon":
        return
    _trap_time += delta
    for hazard in _hazards:
        var phase_time := fmod(_trap_time + float(hazard.phase),4.4)
        var active := phase_time > 1.7 and phase_time < 3.5
        var telegraph := phase_time > 1.1 and phase_time <= 1.7
        var glow: MeshInstance3D = hazard.glow
        if is_instance_valid(glow):
            glow.visible = active or telegraph
            glow.scale.y = 1.0 if active else 0.4
        hazard.cooldown = maxf(0.0,float(hazard.cooldown)-delta)
        var pos: Vector3 = hazard.position
        var size: Vector2 = hazard.size
        var p := player.global_position
        if active and float(hazard.cooldown) <= 0.0 and absf(p.x-pos.x) < size.x/2 and absf(p.z-pos.z) < size.y/2 and p.y >= pos.y-0.3 and p.y < pos.y+0.8:
            hazard.cooldown = 0.75
            player.take_damage(12.0+biome_index*2.0,pos,"hazard")

func _area(parent: Node3D, at: Vector3, dimensions: Vector3, callback: Callable) -> Area3D:
    var area := Area3D.new()
    area.position = at
    area.collision_layer = 0
    area.collision_mask = 2
    var collision := CollisionShape3D.new()
    var shape := BoxShape3D.new()
    shape.size = dimensions
    collision.shape = shape
    area.add_child(collision)
    parent.add_child(area)
    area.body_entered.connect(callback)
    return area

func _save_checkpoint() -> void:
    if not state in ["dungeon","trial"] or not bool(Globals.run.get("active",false)) or _ending_run:
        return
    var p := player.global_position
    var snapshot: Dictionary = player.get_run_snapshot() if player.has_method("get_run_snapshot") else {}
    var encounters: Dictionary = {}
    for id in encounter_nodes:
        if cleared_rooms.has(id) or not is_instance_valid(encounter_nodes[id]):
            continue
        var living: Array = []
        for enemy in encounter_nodes[id].get_children():
            if not enemy is CharacterBody3D or bool(enemy.get("is_dead")):
                continue
            var at: Vector3 = enemy.global_position
            living.append({"archetype":str(enemy.archetype),"hp":float(enemy.hp),"shield":float(enemy.shield),"phase":int(enemy.phase),"position":[at.x,at.y,at.z]})
        encounters[id] = living
    Globals.save_run_checkpoint({"biome":biome_index,"state":state,"seed":run_seed,"position":[p.x,p.y,p.z],"player":snapshot,"encounters":encounters,"cleared_rooms":cleared_rooms.keys(),"key":has_boss_key,"crystal":crystal_used,"boss":boss_defeated,"trial_defeated":trial_defeated,"trial_claimed":trial_claimed,"pending_blessings":pending_blessings.duplicate(),"blessing_options":blessing_options.duplicate()})

func _open_menu(target_page: String) -> void:
    if ui.mode == "blessing":
        return
    ui.show_menu(state == "hub",state == "hub" and not Globals.get_resume_checkpoint().is_empty(),target_page)
    get_tree().paused = true
    Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
    sound.play_cue("menu")

func _close_menu() -> void:
    if ui.mode == "blessing":
        return
    ui.close()
    get_tree().paused = false
    _portal_grace = maxf(_portal_grace,0.25)
    call_deferred("_offer_next_blessing")

func _on_appearance_requested(class_id: String, gender: String, palette: int) -> void:
    if state != "hub":
        return
    if not Globals.select_appearance(class_id,gender,palette):
        ui.notify("Conclua ou retome a incursão salva para alterar o personagem.",5.0)
        return
    player.setup_class_visuals()
    player.reset_for_hub()
    _close_menu()
    sound.play_cue("menu")
    ui.notify(class_id + " · " + ["Eclipse da Fenda","Sangue Lunar","Crepúsculo Astral"][palette])

func _on_upgrade_requested(id: String) -> void:
    if state != "hub":
        return
    if Globals.buy_upgrade(id):
        player.reset_for_hub()
        sound.play_cue("reward")
        ui.show_menu(true,not Globals.get_resume_checkpoint().is_empty(),"altar")
    else:
        ui.notify("Essências insuficientes ou melhoria no limite.")

func _on_amulet_requested(id: String, purchase: bool) -> void:
    if state != "hub":
        return
    var success := Globals.buy_amulet(id) if purchase else Globals.toggle_amulet(id)
    if success:
        player.reset_for_hub()
        sound.play_cue("reward")
        ui.show_menu(true,not Globals.get_resume_checkpoint().is_empty(),"amuletos")
    else:
        ui.notify("Verifique suas essências e os encaixes disponíveis.")

func _on_corruption_requested(level: int) -> void:
    if state == "hub":
        Globals.set_corruption(level)

func _on_audio_requested(channel: String, value: Variant) -> void:
    Globals.set_audio(channel,value)
    sound.configure()

func _on_hp_changed(current: float, _maximum: float) -> void:
    if current < _previous_hp and state in ["dungeon","trial"]:
        sound.play_cue("hurt")
    _previous_hp = current

func _on_combat_state_changed(stats: Dictionary) -> void:
    if not _player_stats.is_empty() and state in ["dungeon","trial"] and is_instance_valid(sound):
        if float(stats.get("power_cooldown",0.0)) > float(_player_stats.get("power_cooldown",0.0)) + 0.2:
            sound.play_cue("spell")
        elif float(stats.get("dash_cooldown",0.0)) > float(_player_stats.get("dash_cooldown",0.0)) + 0.2:
            sound.play_cue("dash")
        elif int(stats.get("combo",0)) != int(_player_stats.get("combo",0)) and int(stats.get("combo",0)) > 0:
            sound.play_cue("slash")
        if int(stats.get("potions",0)) < int(_player_stats.get("potions",0)):
            sound.play_cue("heal")
    _player_stats = stats

func _player_number(property: String, fallback: float = 0.0) -> float:
    if _props.has(property):
        var value = player.get(property)
        if value is float or value is int:
            return float(value)
    return fallback

func _objective_text() -> String:
    if state == "hub":
        return "Prepare-se nos altares e atravesse o Portal Azul." if Globals.get_resume_checkpoint().is_empty() else "Há uma incursão salva. Atravesse o portal para continuar."
    if state == "trial":
        return "Recolha o Artefato no pedestal." if trial_defeated else "Derrote o Arquiteto. Leia os sinais das estátuas."
    if boss_defeated:
        return "Atravesse o Portal Dourado para " + ("selar a Fenda." if biome_index == 3 else "o próximo bioma.")
    if not has_boss_key:
        return "Ala Oeste: vença o encontro e recolha a chave. A Galeria Leste guarda um cristal de cura."
    return "O portão está aberto. Enfrente " + str(BIOMES[biome_index].boss) + "."

func _refresh_hud() -> void:
    if not is_instance_valid(ui):
        return
    var shadow_active := bool(player.get("shadow_guide_active")) if _props.has("shadow_guide_active") else false
    var artifact := bool(player.get("has_architect_artifact")) if _props.has("has_architect_artifact") else false
    ui.update_hud({"class":str(Globals.selected_class),"hp":_player_number("hp",110),"max_hp":_player_number("max_hp",110),"shadow":_player_number("shadow_energy",100),"shadow_max":_player_number("shadow_max",100),"shadow_active":shadow_active,"fury":_player_number("fury"),"potions":int(_player_number("potions",0)),"max_potions":int(_player_number("max_potions",0)),"artifact":artifact,"essence":int(Globals.profile.get("essence",0)) if state == "hub" else int(Globals.run.get("essence",0)),"key":has_boss_key and state != "hub","biome":"SANTUÁRIO · PREPARAÇÃO" if state == "hub" else str(biome_index+1)+" / 4 · "+str(BIOMES[biome_index].name).to_upper(),"objective":_objective_text(),"dash_cd":_player_number("dash_cooldown_timer"),"power_cd":_player_number("power_cooldown"),"power_cd_max":_player_number("power_cooldown_max",3.0)})
