extends CanvasLayer

signal appearance_requested(class_id: String, gender: String, palette: int)
signal start_requested
signal resume_requested
signal abandon_requested
signal close_requested
signal blessing_requested(id: String)
signal upgrade_requested(id: String)
signal amulet_requested(id: String, purchase: bool)
signal corruption_requested(level: int)
signal audio_requested(channel: String, value: Variant)

const INK := Color("0b111b")
const PAPER := Color("dce9ed")
const AQUA := Color("5eead4")
const GOLD := Color("e7c78b")

var screen: Control
var hp_bar: ProgressBar
var shadow_bar: ProgressBar
var fury_bar: ProgressBar
var identity: Label
var health_text: Label
var resources_text: Label
var objective: Label
var biome_label: Label
var hint: Label
var notice: Label
var notice_timer := 0.0
var modal: ColorRect
var panel: PanelContainer
var title: Label
var subtitle: Label
var tabs: HBoxContainer
var content: VBoxContainer
var close_button: Button
var mode := ""
var page := "personagem"
var at_hub := true
var can_resume := false
var chosen_gender := "Masculino"
var chosen_palette := 0
var selected_class := "Guerreiro"
var _badges: Dictionary = {}
var dialogue_panel: PanelContainer
var dialogue_speaker: Label
var dialogue_elvish: Label
var dialogue_translation: Label

class AbilityBadge extends Control:
    var initials := "AT"
    var shortcut := "X / J"
    var caption := "Ataque"
    var progress := 0.0
    var tone := Color("5eead4")
    func _ready() -> void:
        custom_minimum_size = Vector2(85, 88)
        mouse_filter = Control.MOUSE_FILTER_IGNORE
        for row in range(1,3):
            var label := Label.new()
            label.text = initials if row == 0 else (caption if row == 1 else shortcut)
            label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
            label.position = Vector2(0, 10 if row == 0 else (51 if row == 1 else 70))
            label.size = Vector2(85, 25)
            label.add_theme_font_size_override("font_size", 20 if row == 0 else 14)
            label.add_theme_color_override("font_color", Color("dce9ed") if row < 2 else Color("a4b8c7"))
            label.mouse_filter = Control.MOUSE_FILTER_IGNORE
            add_child(label)
    func _draw() -> void:
        draw_circle(Vector2(42.5, 27), 24, Color(0.035, 0.055, 0.09, 0.94))
        draw_arc(Vector2(42.5, 27), 24, 0, TAU, 40, tone.darkened(0.45), 2.0, true)
        if progress > 0.01:
            draw_arc(Vector2(42.5, 27), 24, -PI / 2, -PI / 2 + TAU * clampf(progress, 0.0, 1.0), 40, tone, 3.0, true)
        var center := Vector2(42.5,27)
        var icon_color := Color("e1eaf0") if progress > 0.1 else Color("6d8291")
        match initials:
            "AT":
                draw_line(center + Vector2(-8,9),center + Vector2(10,-11),icon_color,3.5,true)
                draw_line(center + Vector2(-9,1),center + Vector2(0,9),tone,2.5,true)
                draw_polygon(PackedVector2Array([center + Vector2(5,-9),center + Vector2(12,-13),center + Vector2(10,-5)]),PackedColorArray([icon_color]))
            "ES":
                draw_polyline(PackedVector2Array([center + Vector2(-5,-11),center + Vector2(6,-1),center + Vector2(-5,10)]),icon_color,3.0,true)
                draw_line(center + Vector2(-14,-5),center + Vector2(-3,-5),tone,2.0,true)
                draw_line(center + Vector2(-16,2),center + Vector2(-4,2),tone,2.0,true)
                draw_line(center + Vector2(-12,8),center + Vector2(-6,8),tone,2.0,true)
            "AP":
                draw_polyline(PackedVector2Array([center + Vector2(0,-12),center + Vector2(11,-8),center + Vector2(9,5),center + Vector2(0,13),center + Vector2(-9,5),center + Vector2(-11,-8),center + Vector2(0,-12)]),icon_color,2.4,true)
                draw_line(center + Vector2(0,-7),center + Vector2(0,7),tone,2.0,true)
            "PO":
                draw_arc(center,12,-0.6,TAU-1.0,28,tone,2.0,true)
                draw_arc(center,7,0.6,TAU,22,icon_color,2.6,true)
                draw_circle(center + Vector2(1,-1),2.8,icon_color)
            "FU":
                draw_polygon(PackedVector2Array([center + Vector2(2,-14),center + Vector2(-9,2),center + Vector2(-1,2),center + Vector2(-3,14),center + Vector2(10,-3),center + Vector2(2,-3)]),PackedColorArray([icon_color]))
            "CU":
                draw_polyline(PackedVector2Array([center + Vector2(-5,-12),center + Vector2(5,-12),center + Vector2(5,-4),center + Vector2(10,2),center + Vector2(9,11),center + Vector2(-9,11),center + Vector2(-10,2),center + Vector2(-5,-4),center + Vector2(-5,-12)]),icon_color,2.3,true)
                draw_line(center + Vector2(-6,4),center + Vector2(6,4),tone,3.4,true)

func _ready() -> void:
    layer = 12
    process_mode = Node.PROCESS_MODE_ALWAYS
    screen = Control.new()
    screen.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    screen.mouse_filter = Control.MOUSE_FILTER_IGNORE
    add_child(screen)
    var theme := Theme.new()
    theme.default_font_size = 18
    theme.set_color("font_color", "Label", PAPER)
    theme.set_color("font_color", "Button", PAPER)
    theme.set_stylebox("normal", "Button", _style(Color("182333"), Color("40556a"), 8))
    theme.set_stylebox("hover", "Button", _style(Color("253b49"), AQUA, 8))
    theme.set_stylebox("focus", "Button", _style(Color(0, 0, 0, 0), GOLD, 8))
    theme.set_stylebox("pressed", "Button", _style(Color("305058"), GOLD, 8))
    theme.set_stylebox("disabled", "Button", _style(Color("131923"), Color("273341"), 8))
    screen.theme = theme
    _build_hud()
    _build_modal()
    _build_dialogue()

func _build_dialogue() -> void:
    dialogue_panel = PanelContainer.new()
    dialogue_panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
    dialogue_panel.offset_left = -360
    dialogue_panel.offset_right = 360
    dialogue_panel.offset_top = -218
    dialogue_panel.offset_bottom = -128
    dialogue_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
    var plate := _style(Color(0.025,0.04,0.065,0.92),Color("567a83"),9)
    plate.set_content_margin_all(10)
    dialogue_panel.add_theme_stylebox_override("panel",plate)
    screen.add_child(dialogue_panel)
    var text_rows := VBoxContainer.new()
    text_rows.add_theme_constant_override("separation",2)
    text_rows.mouse_filter = Control.MOUSE_FILTER_IGNORE
    dialogue_panel.add_child(text_rows)
    dialogue_speaker = _label("",14,AQUA)
    dialogue_elvish = _label("",15,Color("a8bccb"))
    dialogue_translation = _label("",19,PAPER)
    for text_label in [dialogue_speaker,dialogue_elvish,dialogue_translation]:
        text_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
        text_rows.add_child(text_label)
    dialogue_panel.hide()

func show_dialogue(speaker: String, original: String, translation: String) -> void:
    dialogue_speaker.text = speaker.to_upper() + " · MAVIRI"
    dialogue_elvish.text = original
    dialogue_translation.text = translation
    dialogue_panel.show()

func hide_dialogue() -> void:
    dialogue_panel.hide()

func _style(bg: Color, border: Color, radius: int = 10) -> StyleBoxFlat:
    var s := StyleBoxFlat.new()
    s.bg_color = bg
    s.border_color = border
    s.set_border_width_all(1)
    s.set_corner_radius_all(radius)
    s.set_content_margin_all(16)
    return s

func _label(text_value: String, size: int = 18, color: Color = PAPER) -> Label:
    var label := Label.new()
    label.text = text_value
    label.add_theme_font_size_override("font_size", size)
    label.add_theme_color_override("font_color", color)
    label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    label.mouse_filter = Control.MOUSE_FILTER_IGNORE
    return label

func _bar(color: Color, height: float = 13) -> ProgressBar:
    var result := ProgressBar.new()
    result.show_percentage = false
    result.custom_minimum_size = Vector2(270, height)
    var background := _style(Color("182130"), Color("334153"), 4)
    var fill := _style(color,color.lightened(0.12),4)
    background.set_content_margin_all(0)
    fill.set_content_margin_all(0)
    result.add_theme_stylebox_override("background", background)
    result.add_theme_stylebox_override("fill", fill)
    result.mouse_filter = Control.MOUSE_FILTER_IGNORE
    return result

func _build_hud() -> void:
    var vital_panel := PanelContainer.new()
    vital_panel.position = Vector2(20, 18)
    vital_panel.custom_minimum_size = Vector2(310, 0)
    vital_panel.add_theme_stylebox_override("panel", _style(Color(0.035, 0.055, 0.09, 0.88), Color("526579")))
    vital_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
    screen.add_child(vital_panel)
    var vb := VBoxContainer.new()
    vb.add_theme_constant_override("separation", 5)
    vb.mouse_filter = Control.MOUSE_FILTER_IGNORE
    vital_panel.add_child(vb)
    identity = _label("ANDARILHO DA FENDA", 19, GOLD)
    vb.add_child(identity)
    health_text = _label("Vida", 15)
    vb.add_child(health_text)
    hp_bar = _bar(Color("b64e60"), 16)
    vb.add_child(hp_bar)
    shadow_bar = _bar(Color("7588d8"), 9)
    vb.add_child(shadow_bar)
    fury_bar = _bar(Color("d89a50"), 7)
    vb.add_child(fury_bar)
    resources_text = _label("Essências 0  ·  Frascos 0", 14, Color("aec3d0"))
    vb.add_child(resources_text)

    var quest_panel := PanelContainer.new()
    quest_panel.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
    quest_panel.offset_left = -440
    quest_panel.offset_top = 18
    quest_panel.offset_right = -20
    quest_panel.offset_bottom = 110
    quest_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
    quest_panel.add_theme_stylebox_override("panel", _style(Color(0.035, 0.055, 0.09, 0.84), Color("3b5462")))
    screen.add_child(quest_panel)
    var qv := VBoxContainer.new()
    qv.mouse_filter = Control.MOUSE_FILTER_IGNORE
    quest_panel.add_child(qv)
    biome_label = _label("SANTUÁRIO", 16, AQUA)
    objective = _label("Prepare-se junto ao altar.", 17)
    qv.add_child(biome_label)
    qv.add_child(objective)

    notice = _label("", 21, GOLD)
    notice.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
    notice.offset_top = 172
    notice.offset_left = 250
    notice.offset_right = -250
    notice.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    notice.add_theme_color_override("font_outline_color", INK)
    notice.add_theme_constant_override("outline_size", 6)
    screen.add_child(notice)

    hint = _label("WASD / analógico: mover  ·  Espaço / A: pular\nTab / Start: menu  ·  F / direcional ↑: interagir", 14, Color("b1c5cf"))
    hint.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
    hint.offset_left = 22
    hint.offset_top = -70
    hint.offset_right = 540
    hint.offset_bottom = -18
    hint.add_theme_color_override("font_outline_color", INK)
    hint.add_theme_constant_override("outline_size", 5)
    screen.add_child(hint)

    var actions := HBoxContainer.new()
    actions.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
    actions.offset_left = -540
    actions.offset_top = -115
    actions.offset_right = -20
    actions.offset_bottom = -20
    actions.mouse_filter = Control.MOUSE_FILTER_IGNORE
    screen.add_child(actions)
    var data := [["attack", "AT", "Ataque", "X / J"], ["dash", "ES", "Esquiva", "B / Shift"], ["parry", "AP", "Aparar", "LB / K"], ["power", "PO", "Poder", "Y / E"], ["fury", "FU", "Fúria", "RT / R"], ["heal", "CU", "Cura", "RB / Q"]]
    for entry in data:
        var badge := AbilityBadge.new()
        badge.initials = entry[1]
        badge.caption = entry[2]
        badge.shortcut = entry[3]
        badge.tone = GOLD if entry[0] == "fury" else AQUA
        actions.add_child(badge)
        _badges[entry[0]] = badge

func _build_modal() -> void:
    modal = ColorRect.new()
    modal.color = Color(0.015, 0.025, 0.045, 0.85)
    modal.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    modal.mouse_filter = Control.MOUSE_FILTER_STOP
    screen.add_child(modal)
    var center := CenterContainer.new()
    center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    modal.add_child(center)
    panel = PanelContainer.new()
    panel.custom_minimum_size = Vector2(860, 560)
    panel.add_theme_stylebox_override("panel", _style(Color("101b29"), Color("74857e"), 16))
    center.add_child(panel)
    var layout := VBoxContainer.new()
    layout.add_theme_constant_override("separation", 13)
    panel.add_child(layout)
    var head := HBoxContainer.new()
    layout.add_child(head)
    title = _label("ANDARILHO DA FENDA", 28, GOLD)
    title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    head.add_child(title)
    close_button = _button("Voltar · Tab / B", func(): close_requested.emit())
    head.add_child(close_button)
    subtitle = _label("", 16, Color("a9c2cc"))
    layout.add_child(subtitle)
    tabs = HBoxContainer.new()
    tabs.add_theme_constant_override("separation", 8)
    layout.add_child(tabs)
    var scroll := ScrollContainer.new()
    scroll.custom_minimum_size = Vector2(815, 360)
    scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
    scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
    layout.add_child(scroll)
    content = VBoxContainer.new()
    content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    content.add_theme_constant_override("separation", 12)
    scroll.add_child(content)
    modal.hide()

func _button(text_value: String, action: Callable, minimum: Vector2 = Vector2(0, 42)) -> Button:
    var button := Button.new()
    button.text = text_value
    button.custom_minimum_size = minimum
    button.focus_mode = Control.FOCUS_ALL
    button.pressed.connect(action)
    return button

func _clear(node: Node) -> void:
    for child in node.get_children():
        node.remove_child(child)
        child.queue_free()

func show_menu(hub: bool, resume_available: bool = false, target_page: String = "personagem") -> void:
    at_hub = hub
    can_resume = resume_available
    page = target_page if hub else "audio"
    chosen_gender = str(Globals.selected_gender)
    chosen_palette = int(Globals.selected_palette)
    selected_class = str(Globals.selected_class)
    mode = "menu"
    modal.show()
    close_button.show()
    tabs.show()
    title.text = "SANTUÁRIO DAS FENDAS" if hub else "INCURSÃO EM PAUSA"
    subtitle.text = "Personagem, preparação e equipamentos. A seleção de classe fecha este painel." if hub else "A partida está pausada. Equipamentos e classe são alterados no Santuário."
    _clear(tabs)
    var pages := {"personagem": "Personagem", "altar": "Altar", "amuletos": "Amuletos", "audio": "Áudio e controles"}
    for id in pages:
        if not hub and id != "audio":
            continue
        tabs.add_child(_button(pages[id], _switch_page.bind(id)))
    _render_page()

func _switch_page(id: String) -> void:
    page = id
    _render_page()

func _render_page() -> void:
    _clear(content)
    match page:
        "personagem": _character_page()
        "altar": _altar_page()
        "amuletos": _amulet_page()
        _: _audio_page()
    if not at_hub or can_resume:
        content.add_child(HSeparator.new())
        content.add_child(_button("Encerrar incursão · guardar 60% das essências",func(): abandon_requested.emit()))
    call_deferred("_focus_first")

func _character_page() -> void:
    var row := HBoxContainer.new()
    row.add_theme_constant_override("separation", 15)
    content.add_child(row)
    var gender := OptionButton.new()
    gender.add_item("Andarilho — masculino")
    gender.add_item("Andarilha — feminino")
    gender.selected = 1 if chosen_gender == "Feminino" else 0
    gender.disabled = can_resume
    gender.custom_minimum_size = Vector2(260, 42)
    gender.item_selected.connect(func(index: int): chosen_gender = "Feminino" if index == 1 else "Masculino")
    row.add_child(gender)
    var palette := OptionButton.new()
    for name_value in ["Eclipse da Fenda", "Sangue Lunar", "Crepúsculo Astral"]:
        palette.add_item(name_value)
    palette.selected = chosen_palette
    palette.disabled = can_resume
    palette.custom_minimum_size = Vector2(280, 42)
    palette.item_selected.connect(func(index: int): chosen_palette = index)
    row.add_child(palette)
    content.add_child(_label("A incursão salva mantém seu personagem. Continue ou encerre-a para escolher outra classe." if can_resume else "Escolha uma classe para confirmar aparência e voltar ao jogo.", 16))
    var grid := GridContainer.new()
    grid.columns = 3
    grid.add_theme_constant_override("h_separation", 10)
    grid.add_theme_constant_override("v_separation", 10)
    content.add_child(grid)
    var subtitles := {"Guerreiro":"Espada · alcance e equilíbrio", "Tanque":"Maça e escudo · resistência", "Arqueiro":"Arco · mobilidade e precisão", "Mago":"Cajado · leque de projéteis", "Bruxo":"Grimório · corrupção", "Demônio":"Garras · pressão corpo a corpo"}
    for id in ["Guerreiro", "Tanque", "Arqueiro", "Mago", "Bruxo", "Demônio"]:
        var button := _button(id + "\n" + str(subtitles[id]), _choose_class.bind(id), Vector2(250, 68))
        button.disabled = can_resume
        button.add_theme_font_size_override("font_size", 16)
        grid.add_child(button)
    content.add_child(HSeparator.new())
    var bottom := HBoxContainer.new()
    bottom.add_theme_constant_override("separation", 12)
    content.add_child(bottom)
    if can_resume:
        bottom.add_child(_button("Continuar incursão salva", func(): resume_requested.emit()))
    else:
        bottom.add_child(_button("Entrar na Fenda", func(): start_requested.emit()))
    content.add_child(_label("Também é possível entrar atravessando o Portal Azul. Mudanças de classe ficam disponíveis entre incursões.", 14, Color("a6b9c6")))

func _choose_class(id: String) -> void:
    appearance_requested.emit(id, chosen_gender, chosen_palette)

func _altar_page() -> void:
    content.add_child(_label("Essências guardadas: " + str(Globals.profile.get("essence", 0)), 21, GOLD))
    var descriptions := {"vitality": ["Vitalidade", "Aumenta a vida máxima nas próximas incursões."], "force": ["Poder rúnico", "Fortalece ataques e poderes."], "flask": ["Frascos", "Amplia as cargas de cura disponíveis."]}
    var levels: Dictionary = Globals.profile.get("upgrades", {})
    for id in ["vitality", "force", "flask"]:
        var row := HBoxContainer.new()
        content.add_child(row)
        var info := _label(str(descriptions[id][0]) + " · nível " + str(levels.get(id, 0)) + "\n" + str(descriptions[id][1]), 17)
        info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
        row.add_child(info)
        row.add_child(_button("Melhorar · " + str(Globals.upgrade_cost(id)), func(): upgrade_requested.emit(id), Vector2(190, 55)))
    content.add_child(HSeparator.new())
    content.add_child(_label("Corrupção da próxima incursão", 18, AQUA))
    var corruption := OptionButton.new()
    var unlocked := clampi(int(Globals.profile.get("corruption_unlocked", 0)), 0, 5)
    for level in range(unlocked + 1):
        corruption.add_item("Corrupção " + str(level) + (" — jornada inicial" if level == 0 else " — desafio ampliado"))
    corruption.selected = clampi(int(Globals.profile.get("corruption", 0)), 0, unlocked)
    corruption.custom_minimum_size.y = 42
    corruption.item_selected.connect(func(level: int): corruption_requested.emit(level))
    content.add_child(corruption)
    content.add_child(_label("Vencer os quatro biomas abre novos níveis de Corrupção, até o nível 5.", 15, Color("a6b9c6")))

func _amulet_page() -> void:
    content.add_child(_label("Amuletos · essências guardadas: " + str(Globals.profile.get("essence", 0)), 20, GOLD))
    var unlocked: Array = Globals.profile.get("unlocked_amulets", [])
    var equipped: Array = Globals.profile.get("equipped_amulets", [])
    for id in Globals.AMULET_DATA:
        var data: Dictionary = Globals.AMULET_DATA[id]
        var row := HBoxContainer.new()
        content.add_child(row)
        var info := _label(str(data.get("name", id)) + "\n" + str(data.get("description", data.get("desc", "Relíquia de preparação."))), 16)
        info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
        row.add_child(info)
        var owned := unlocked.has(id)
        var text_value := ("Remover" if equipped.has(id) else "Equipar") if owned else ("Desbloquear · " + str(data.get("price", data.get("cost", 0))))
        row.add_child(_button(text_value, func(): amulet_requested.emit(id, not owned), Vector2(180, 52)))
    content.add_child(_label("O limite de encaixes é respeitado ao equipar. A troca é feita apenas no Santuário.", 14, Color("a6b9c6")))

func _audio_page() -> void:
    var audio: Dictionary = Globals.profile.get("audio", {"music": 0.45, "sfx": 0.75, "muted": false})
    for channel in ["music", "sfx"]:
        var row := HBoxContainer.new()
        content.add_child(row)
        var label := _label("Música" if channel == "music" else "Efeitos sonoros", 18)
        label.custom_minimum_size.x = 180
        row.add_child(label)
        var slider := HSlider.new()
        slider.min_value = 0.0
        slider.max_value = 1.0
        slider.step = 0.05
        slider.value = float(audio.get(channel, 0.7))
        slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
        slider.custom_minimum_size.y = 45
        slider.value_changed.connect(func(value: float): audio_requested.emit(channel, value))
        row.add_child(slider)
    var muted := CheckBox.new()
    muted.text = "Silenciar áudio"
    muted.button_pressed = bool(audio.get("muted", false))
    muted.toggled.connect(func(value: bool): audio_requested.emit("muted", value))
    content.add_child(muted)
    content.add_child(HSeparator.new())
    content.add_child(_label("Mover: WASD / analógico esquerdo · Câmera: arrastar com botão do meio / analógico direito\nPular: Espaço / A · Atacar: clique esquerdo ou J / X · Esquivar: Shift / B\nAparar: botão direito ou K / LB · Poder: E / Y · Fúria: R / RT\nCura: Q / RB · Sombra: C / direcional ↓ · Interagir: F / direcional ↑\nMenu: Tab / Start · Menus: setas / direcional, Enter / A para confirmar", 16, Color("b7cbd4")))

func show_blessings(options: Array) -> void:
    mode = "blessing"
    modal.show()
    close_button.hide()
    tabs.hide()
    title.text = "BÊNÇÃO DA FENDA"
    subtitle.text = "Sala concluída. Escolha uma recompensa para esta incursão."
    _clear(content)
    var row := HBoxContainer.new()
    row.add_theme_constant_override("separation", 15)
    content.add_child(row)
    for data in options:
        var card := PanelContainer.new()
        card.custom_minimum_size = Vector2(255, 300)
        card.add_theme_stylebox_override("panel", _style(Color("172b36"), Color("4c7a7d"), 10))
        row.add_child(card)
        var vb := VBoxContainer.new()
        vb.add_theme_constant_override("separation", 16)
        card.add_child(vb)
        vb.add_child(_label(str(data.get("name", data.id)), 23, GOLD))
        var description := _label(str(data.get("description", "")), 17)
        description.size_flags_vertical = Control.SIZE_EXPAND_FILL
        vb.add_child(description)
        vb.add_child(_button("Receber bênção", func(): blessing_requested.emit(str(data.id))))
    call_deferred("_focus_first")

func show_result(victory: bool, earned: int, description: String) -> void:
    mode = "result"
    modal.show()
    tabs.hide()
    close_button.hide()
    title.text = "A FENDA FOI SELADA" if victory else "A INCURSÃO TERMINOU"
    subtitle.text = "O progresso permanente foi guardado."
    _clear(content)
    content.add_child(_label(description, 22))
    content.add_child(_label("Essências guardadas nesta jornada: " + str(earned), 23, GOLD))
    content.add_child(_label("Prepare outra classe, equipe amuletos ou fortaleça o personagem no altar.", 18, Color("b7cbd4")))
    content.add_child(_button("Voltar ao Santuário", func(): close_requested.emit(), Vector2(0, 55)))
    call_deferred("_focus_first")

func _focus_first() -> void:
    var buttons := content.find_children("*", "Button", true, false)
    for button in buttons:
        if not button.disabled and button.is_visible_in_tree():
            button.grab_focus()
            break

func close() -> void:
    modal.hide()
    mode = ""
    var focus := screen.get_viewport().gui_get_focus_owner()
    if focus:
        focus.release_focus()

func notify(text_value: String, seconds: float = 3.5) -> void:
    notice.text = text_value
    notice_timer = seconds

func update_hud(stats: Dictionary) -> void:
    identity.text = str(stats.get("class", "Guerreiro")) + (" · ARTEFATO" if bool(stats.get("artifact", false)) else "")
    var current := float(stats.get("hp", 0.0))
    var maximum := maxf(1.0, float(stats.get("max_hp", 1.0)))
    hp_bar.max_value = maximum
    hp_bar.value = current
    health_text.text = "Vida %d / %d   ·   Sombra %s" % [int(ceil(current)), int(maximum), "ativa" if bool(stats.get("shadow_active", false)) else "recolhida"]
    shadow_bar.max_value = maxf(1.0, float(stats.get("shadow_max", 100.0)))
    shadow_bar.value = float(stats.get("shadow", 0))
    fury_bar.max_value = 100
    fury_bar.value = float(stats.get("fury", 0))
    resources_text.text = "Essências %d  ·  Frascos %d/%d%s" % [int(stats.get("essence", 0)), int(stats.get("potions", 0)), int(stats.get("max_potions", 0)), "  ·  Chave" if bool(stats.get("key", false)) else ""]
    biome_label.text = str(stats.get("biome", "SANTUÁRIO"))
    objective.text = str(stats.get("objective", ""))
    for id in _badges:
        var value := 1.0
        if id == "fury":
            value = float(stats.get("fury", 0.0)) / 100.0
        elif id == "heal":
            value = 1.0 if int(stats.get("potions", 0)) > 0 else 0.0
        elif id == "dash":
            value = 1.0 - clampf(float(stats.get("dash_cd", 0.0)) / 0.65, 0.0, 1.0)
        elif id == "power":
            value = 1.0 - clampf(float(stats.get("power_cd", 0.0)) / maxf(0.1, float(stats.get("power_cd_max", 3.0))), 0.0, 1.0)
        _badges[id].progress = value
        _badges[id].queue_redraw()

func _process(delta: float) -> void:
    if notice_timer > 0.0:
        notice_timer -= delta
        notice.modulate.a = clampf(notice_timer, 0.0, 1.0)
    else:
        notice.text = ""
        notice.modulate.a = 1.0
