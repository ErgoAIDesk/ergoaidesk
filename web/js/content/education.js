// Pustaka edukasi singkat. Setiap kartu menyatakan jenisnya:
//  - "umum"     : panduan umum, tidak diukur oleh aplikasi
//  - "terukur"  : terkait aspek yang dapat diperkirakan aplikasi (dengan keterbatasan)
// Angka hanya dicantumkan bila tertulis pada sumber yang sudah diperiksa (lihat `source`).
const OSHA = { title: "OSHA — Computer Workstations eTool: Good Working Positions", url: "https://osha.gov/etools/computer-workstations/positions" };
const CAL = { title: "Cal/OSHA — Computer Ergonomics booklet", url: "https://www.dir.ca.gov/dosh/dosh_publications/computerErgo.pdf" };

export const EDUCATION = [
  { id: "intro", topic: "Dasar", title: "Mengapa posisi netral membantu", kind: "umum",
    body: ["Posisi netral adalah posisi di mana sendi berada pada sikap yang santai, bukan terpuntir atau terlalu menekuk. Ini membuat otot tidak bekerja lebih keras dari yang perlu.",
           "Aplikasi ini tidak memprediksi atau mendiagnosis keluhan. Ia hanya membantu Anda melihat pengaturan workstation dan menyesuaikannya."],
    source: OSHA },
  { id: "siku", topic: "Siku & lengan", title: "Siku dan lengan atas", kind: "terukur", measures: ["elbow", "upperarm", "forearm"],
    body: ["OSHA menyebut siku sebaiknya ditekuk sekitar 90 hingga 120 derajat, dengan lengan dekat ke badan.",
           "Jika siku terlalu lurus, dekatkan keyboard dan mouse atau naikkan kursi sedikit. Jika terlalu menekuk, turunkan kursi atau naikkan permukaan kerja.",
           "Aplikasi menghitung sudut siku dari titik bahu, siku, dan pergelangan di gambar 2D, sehingga hasilnya perkiraan."],
    source: OSHA },
  { id: "pinggul", topic: "Kursi & badan", title: "Badan, pinggul, dan sandaran", kind: "terukur", measures: ["hip", "trunk", "back_contact"],
    body: ["Menurut OSHA, punggung sebaiknya ditopang penuh oleh sandaran dengan penyangga lumbar yang sesuai, duduk tegak atau sedikit condong ke belakang.",
           "OSHA juga menyebut sudut paha–badan lebih besar dari 90°, dan pada duduk condong ke belakang badan berada pada kisaran 105–120° dari paha.",
           "Aplikasi tidak dapat memastikan punggung menyentuh sandaran dari sebuah gambar. Anda dapat mencatatnya secara manual."],
    source: OSHA },
  { id: "lutut", topic: "Kaki", title: "Lutut dan kaki", kind: "terukur", measures: ["knee", "thigh", "shin", "foot", "foot_support"],
    body: ["OSHA menyebut lutut berada sekitar setinggi pinggul dengan kaki sedikit ke depan, dan kaki ditopang penuh oleh lantai atau penyangga kaki.",
           "OSHA tidak memberi angka sudut lutut, sehingga rentang di aplikasi ini adalah nilai awal yang perlu ditinjau ahli.",
           "Jika kaki menggantung, turunkan kursi bila memungkinkan atau gunakan penyangga kaki."],
    source: OSHA },
  { id: "kepala", topic: "Kepala & leher", title: "Kepala dan leher", kind: "terukur", measures: ["neck"],
    body: ["Panduan umum menyarankan kepala dan leher tegak sejajar dengan badan, tidak menunduk atau menengadah berlebihan.",
           "Posisi kepala dari satu foto samping hanya perkiraan, karena titik acuan tulang leher tidak terlihat. Gunakan hasilnya sebagai pengingat, bukan ukuran klinis."],
    source: CAL },
  { id: "monitor", topic: "Monitor", title: "Jarak dan tinggi monitor", kind: "umum", measures: ["distance", "monitor_height"],
    body: ["Aplikasi tidak dapat mengukur jarak mata ke layar dari satu gambar tanpa kalibrasi skala, sehingga nilainya diisi manual atau ditandai 'belum dapat diukur'.",
           "Praktik umum: tepi atas layar sekitar setinggi mata atau sedikit di bawahnya, dan layar cukup dekat untuk dibaca tanpa memajukan kepala. Rentang jarak di aplikasi adalah nilai awal yang belum diverifikasi pada sumber di proyek ini.",
           "Booklet Cal/OSHA memiliki bagian khusus tentang tinggi dan jarak monitor."],
    source: CAL },
  { id: "jeda", topic: "Kebiasaan", title: "Jeda dan variasi posisi", kind: "umum",
    body: ["OSHA mengingatkan bahwa sebaik apa pun posisi, duduk diam dalam waktu lama tidak sehat, dan sebaiknya posisi diubah secara berkala sepanjang hari.",
           "Berdiri dan berjalan sebentar secara teratur adalah cara sederhana untuk memecah kebiasaan duduk lama."],
    source: OSHA },
  { id: "foto", topic: "Cara memakai aplikasi", title: "Agar hasil lebih dapat dipercaya", kind: "umum",
    body: ["Ambil gambar dari samping dengan kamera stabil sejajar pinggul hingga dada, jarak cukup agar kepala hingga kaki masuk bingkai.",
           "Duduk seperti biasa, gunakan pakaian yang tidak menutupi garis siku dan lutut, dan pastikan cahaya cukup.",
           "Ulangi beberapa kali pada waktu berbeda. Hasil dari satu gambar tidak mewakili seluruh hari kerja."],
    source: null }
];
