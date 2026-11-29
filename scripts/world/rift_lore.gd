extends RefCounted
## Maviri: an original miniature language for this game's first voiced pilot.
## Speech is procedural formant synthesis, not natural TTS or recorded actors.

const LANGUAGE_NAME := "Maviri"
const ROOTS := {
    "mavi":"memória, origem", "zura":"fenda", "keta":"limiar, portal",
    "navo":"caminho", "sevi":"sombra", "kori":"luz", "tavu":"vida",
    "nima":"essência", "daku":"chave", "venu":"selo; selar", "peka":"pedra",
    "rava":"chama", "senu":"eco", "kavu":"coroa", "temi":"guardar, proteger",
    "pavi":"atravessar", "zeki":"romper", "vemi":"lembrar",
    "zavu":"escolher", "neri":"retornar"
}
const PARTICLES := {"mi":"eu", "va":"você", "ki":"negação", "ri":"de, posse", "ta":"resultado concluído"}
const LINES := {
    "sanctuary":{
        "speaker":"Eco do Santuário", "elvish":"Mavi vemi. Navo zavu.",
        "pt":"Recorde suas origens. Escolha seu caminho.", "pitch":165.0
    },
    "portal":{
        "speaker":"Sombra Guia", "elvish":"Keta pavi. Tavu temi.",
        "pt":"Atravesse o limiar. Preserve sua vida.", "pitch":190.0
    },
    "key":{
        "speaker":"Andarilho", "elvish":"Daku venu zeki.",
        "pt":"A chave rompe o selo.", "pitch":150.0
    },
    "architect":{
        "speaker":"Arquiteto da Fenda", "elvish":"Nima zavu. Mavi ki zeki.",
        "pt":"Escolha sua essência. Não rompa a memória.", "pitch":118.0
    },
    "artifact":{
        "speaker":"Eco do Arquiteto", "elvish":"Venu ri va. Keta pavi.",
        "pt":"O selo agora é seu. Atravesse o limiar.", "pitch":135.0
    },
    "guardian":{
        "speaker":"Guardião Rúnico", "elvish":"Mi keta temi. Va ki pavi.",
        "pt":"Eu guardo o limiar. Você não passará.", "pitch":105.0
    },
    "victory":{
        "speaker":"Sombra Guia", "elvish":"Zura ta venu. Mavi neri.",
        "pt":"A Fenda está selada. A memória retorna.", "pitch":185.0
    },
    "death":{
        "speaker":"Sombra Guia", "elvish":"Tavu neri. Navo ki zeki.",
        "pt":"Retorne à vida. Não abandone o caminho.", "pitch":175.0
    }
}

static func line(id: String) -> Dictionary:
    return LINES.get(id,{}).duplicate()
