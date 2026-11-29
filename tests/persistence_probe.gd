extends SceneTree
## Invoked in fresh processes with an exclusive XDG_DATA_HOME.
var OUT := ""
var g: Node
var checks: Array[Dictionary] = []
var errors_seen: Array[String] = []

func _initialize() -> void:
    call_deferred("_run")

func check(condition: bool, label: String, value: Variant = null) -> void:
    checks.append({"passed": condition, "label": label, "value": value})
    print(("PASS " if condition else "FAIL ") + label + " " + str(value))

func _equivalent(a: Variant, b: Variant) -> bool:
    if (a is int or a is float) and (b is int or b is float):
        return is_equal_approx(float(a), float(b))
    if a is Dictionary and b is Dictionary:
        if a.size() != b.size():
            return false
        for key in a:
            if not b.has(key) or not _equivalent(a[key], b[key]):
                return false
        return true
    if a is Array and b is Array:
        if a.size() != b.size():
            return false
        for i in range(a.size()):
            if not _equivalent(a[i], b[i]):
                return false
        return true
    return a == b

func _snapshot() -> Dictionary:
    return {"version": g.SAVE_VERSION, "profile": g.profile.duplicate(true), "run": g.run.duplicate(true)}

func _write_json(path: String, value: Variant) -> void:
    var file := FileAccess.open(path, FileAccess.WRITE)
    file.store_string(JSON.stringify(value, "\t"))
    file.close()

func _run() -> void:
    var requested_output := OS.get_environment("ANDARILHO_TEST_OUT")
    if requested_output.is_empty():
        push_error("Execute pelo runner tests/run_checks.py para preservar o perfil do jogador.")
        quit(2)
        return
    OUT = requested_output.trim_suffix("/") + "/"
    if not OS.get_user_data_dir().begins_with(OUT + "xdg/"):
        push_error("A pasta de usuário não está isolada; nenhuma falha será injetada.")
        quit(2)
        return
    g = root.get_node("Globals")
    g.set_process(false)
    g.persistence_error.connect(func(message: String): errors_seen.append(message))
    var args := OS.get_cmdline_user_args()
    var mode := str(args[0]) if args.size() > 0 else "read_main"
    var user_dir := OS.get_user_data_dir()
    check(user_dir.begins_with(OUT + "xdg/"), "Isolated user-data location", user_dir)
    check(not OS.has_feature("web"), "Native branch avoids JavaScriptBridge", OS.has_feature("web"))
    print("SAVE_FILE " + ProjectSettings.globalize_path(g.SAVE_PATH))
    if mode == "write":
        _write_fixture()
    elif mode == "read_main":
        _read_fixture("B")
    elif mode == "read_backup" or mode == "read_missing" or mode == "read_schema_invalid":
        _read_fixture("A")
    elif mode == "recover_and_save":
        _read_fixture("A")
        check(g.save_profile(), "Recovered profile can be saved again")
        var backup = JSON.parse_string(FileAccess.get_file_as_string(g.SAVE_PATH + ".backup"))
        var expected_a = JSON.parse_string(FileAccess.get_file_as_string(OUT + "expected-A.json"))
        check(backup is Dictionary and _equivalent(backup, expected_a), "Saving after recovery preserves a valid backup", backup)
    elif mode == "write_failure":
        _read_fixture("B")
        var before := FileAccess.get_file_as_string(g.SAVE_PATH)
        g.profile.essence += 99
        var ok: bool = g.save_profile()
        check(not ok and not g.last_save_ok and errors_seen.size() == 1, "Write failure propagates return value, flag and signal", [ok, g.last_save_ok, errors_seen.size()])
        check(FileAccess.get_file_as_string(g.SAVE_PATH) == before, "Failed temp write preserves primary save")
    elif mode == "backup_copy_failure":
        _read_fixture("B")
        var before_primary := FileAccess.get_file_as_string(g.SAVE_PATH)
        var before_backup := FileAccess.get_file_as_string(g.SAVE_PATH + ".backup")
        g.profile.essence += 99
        var ok: bool = g.save_profile()
        check(not ok and not g.last_save_ok and errors_seen.size() == 1, "Backup-copy failure propagates return, flag and signal", [ok, g.last_save_ok, errors_seen.size()])
        check(FileAccess.get_file_as_string(g.SAVE_PATH) == before_primary, "Backup-copy failure preserves primary")
        check(FileAccess.get_file_as_string(g.SAVE_PATH + ".backup") == before_backup, "Backup-copy failure preserves previous valid backup")
        check(not FileAccess.file_exists(g.SAVE_PATH + ".tmp"), "Backup-copy failure cleans staged primary")
    elif mode == "corrupt_both":
        check(g.profile.essence == 0 and g.selected_class == "Guerreiro" and not g.run.active, "Both corrupt copies fall back to safe defaults", [g.profile.essence, g.selected_class, g.run.active])
    var failed := checks.filter(func(result): return not result.passed).size()
    _write_json(OUT + mode + "-results.json", {"mode": mode, "passed": checks.size() - failed, "failed": failed, "checks": checks, "errors": errors_seen, "save_path": ProjectSettings.globalize_path(g.SAVE_PATH), "profile": g.profile, "run": g.run})
    print("PERSISTENCE_RESULT " + mode + " passed=%d failed=%d" % [checks.size() - failed, failed])
    quit(0 if failed == 0 else 1)

func _write_fixture() -> void:
    g.profile = g._default_profile()
    g.run = g._default_run()
    g.profile.essence = 1234
    g.profile.upgrades = {"vitality": 3, "force": 2, "flask": 1}
    g.profile.unlocked_amulets = ["vigor", "fang", "catalyst", "ward", "stride"]
    g.profile.equipped_amulets = ["ward", "catalyst", "stride"]
    g.profile.clears = 2
    g.profile.corruption_unlocked = 3
    g.profile.corruption = 2
    g.profile.best_biome = 3
    g.profile.runs = 17
    g.profile.total_active_seconds = 1234.25
    check(g.select_appearance("Bruxo", "Feminino", 2), "Appearance accepted before active run")
    g.set_audio("music", 0.17)
    g.set_audio("sfx", 0.83)
    g.set_audio("muted", true)
    g.begin_run(2)
    g.add_essence(97)
    check(g.add_blessing("explosive_dash"), "First blessing accepted")
    check(g.add_blessing("shadow_bleed"), "Second blessing accepted")
    check(not g.add_blessing("shadow_bleed"), "Duplicate blessing rejected")
    g.run.architect = true
    var checkpoint := {
        "biome": 2, "state": "dungeon", "position": [4.5, 2.0, -14.25],
        "seed": 123456, "cleared_rooms": ["hall", "west"], "key": true,
        "crystal": false, "boss": false, "trial_defeated": true, "trial_claimed": true,
        "pending_blessings": ["east"], "blessing_options": ["ricochet", "lifesteal", "vigor"],
        "player": {"hp": 48.25, "class": "Bruxo", "potions": 1, "fury": 62.5, "shadow_energy": 28.25, "artifact": true, "blessings": ["explosive_dash", "shadow_bleed"]},
        "encounters": {"east": [{"archetype": "veteran", "hp": 51.75, "shield": 12.0, "phase": 1, "position": [14.25, 2.0, -7.5]}]}
    }
    g.save_run_checkpoint(checkpoint)
    check(g.save_profile(), "Generation A written successfully")
    _write_json(OUT + "expected-A.json", _snapshot())
    # Only one subsequent save: .backup must be the complete previous generation.
    g.profile.essence += 77
    g.profile.total_active_seconds = 1241.5
    g.run.essence += 19
    g.run.checkpoint.player.hp = 33.5
    g.run.checkpoint.position = [7.25, 2.0, -17.5]
    check(g.save_profile(), "Generation B atomically replaces A")
    _write_json(OUT + "expected-B.json", _snapshot())
    check(FileAccess.file_exists(g.SAVE_PATH), "Primary save exists")
    check(FileAccess.file_exists(g.SAVE_PATH + ".backup"), "Previous-generation backup exists")
    check(not FileAccess.file_exists(g.SAVE_PATH + ".tmp"), "Successful save leaves no temporary file")
    var backup = JSON.parse_string(FileAccess.get_file_as_string(g.SAVE_PATH + ".backup"))
    var expected_a = JSON.parse_string(FileAccess.get_file_as_string(OUT + "expected-A.json"))
    check(backup == expected_a, "Backup contains exactly generation A")
    check(errors_seen.is_empty(), "No persistence failure signal on successful writes")

func _read_fixture(generation: String) -> void:
    var expected: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(OUT + "expected-" + generation + ".json"))
    for key in expected.profile:
        check(g.profile.has(key) and _equivalent(g.profile[key], expected.profile[key]), "Profile field round trip: " + str(key), g.profile.get(key))
    for key in expected.run:
        check(g.run.has(key) and _equivalent(g.run[key], expected.run[key]), "Run field round trip: " + str(key), g.run.get(key))
    check(g.selected_class == "Bruxo" and g.selected_gender == "Feminino" and g.selected_palette == 2, "Selected appearance restored to live fields", [g.selected_class, g.selected_gender, g.selected_palette])
    check(_equivalent(g.get_resume_checkpoint(), expected.run.checkpoint), "Resume checkpoint reproduces nested data")
    var modifiers: Dictionary = g.get_player_modifiers()
    check(is_equal_approx(float(modifiers.hp_bonus), 30.0) and is_equal_approx(float(modifiers.damage_mult), 1.12) and is_equal_approx(float(modifiers.power_mult), 1.24) and is_equal_approx(float(modifiers.speed_mult), 1.08) and is_equal_approx(float(modifiers.damage_taken_mult), 0.92) and int(modifiers.flask_bonus) == 1, "Loaded upgrades and amulets affect computed stats", modifiers)
    check(g.has_blessing("explosive_dash") and g.has_blessing("shadow_bleed") and g.run.blessings.size() == 2, "Loaded blessings remain distinct")
    check(not g.select_appearance("Mago", "Masculino", 0), "Resumed run still prevents changing class")

