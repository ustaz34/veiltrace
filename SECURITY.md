# Güvenlik

Açığı herkese açık bir issue olarak yazmayın. Deponun **Security** sekmesindeki **Report a vulnerability** düğmesini kullanın.

VeilTrace güvenilmeyen sitelerin içeriğini işler. Özellikle şunlar açık sayılır:

- Taranan sitenin HTML raporunda kod çalıştırabilmesi
- Taranan sitenin istekleri yerel ağa yönlendirebilmesi

Bilinen sınır: Adres denetimi ile bağlantı arasında DNS yanıtı değiştirilebilir (DNS rebinding). VeilTrace'i, iç ağında hassas servisler olan bir sunucuda dışarıdan alınan listelerle çalıştıracaksanız ağ erişimini ayrıca kısıtlayın.
