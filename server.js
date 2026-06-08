    const express = require('express');
    const app = express();

    // настройваме сървъра да използва ejs
    app.set('view engine', 'ejs');

    // прави папката public достъпна за браузъра
    app.use(express.static('public'));

    // превежда данните от браузъра да станат четими за сървъра чрез req.body
    app.use(express.urlencoded({ extended: true }));

    const PORT = 3000;

    const sqlite3 = require('sqlite3').verbose();

    // създаваме (или отваряме ако вече съществува) файла с базата данни в нашата папка
    const db = new sqlite3.Database('./database.db', function(err) {
        if (err) {
            console.error("Грешка при отваряне на базата данни.", err.message);
        } else {
            console.log("Успешна връзка с SQLite базата данни.");
        }
    });

    // създаваме таблици
    db.serialize(function() {
        db.run(`CREATE TABLE IF NOT EXISTS Products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE,
            title TEXT,
            image TEXT,
            short_desc TEXT,
            long_desc TEXT,
            price INTEGER
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS Orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_slug TEXT,       
            customer_name TEXT, 
            customer_address TEXT,     
            customer_email TEXT      
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS Reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_slug TEXT,
            customer_email TEXT,
            rating INTEGER,
            review_text TEXT
        )`);

        // при стартиране на програмата добавяме парфюмите (когато няма още в базата)
        db.get("SELECT COUNT(*) AS count FROM Products", function(err, row) {
            if (row.count === 0) {
                const initialProducts = [
                    ['chanel', 'Chanel No. 5', 'chanel.jpg', 'Класически дамски аромат с алдехиди и жасмин', 'Вдъхновен от женствената елегантност, Chanel N°5 е вечен флорален аромат. Започва с искрящата свежест на емблематичните алдехиди, преминавайки в луксозна пудрена следа благодарение на жасмина.', 125],
                    ['dior', 'Dior Sauvage', 'dior.jpg', 'Свеж и пикантен мъжки аромат с бергамот и амброксан', 'Вдъхновен от откритите пространства, Sauvage е силно концентриран аромат. Започва с острата свежест на калабрийски бергамот, преминавайки в мощна дървесна следа благодарение на амброксана.', 105],
                    ['tomford', 'TF Black Orchid', 'tomford.jpg', 'Луксозен, тъмен аромат с черен трюфел и орхидея', 'Екзотичен и чувствен аромат. Отваря се с нотки на черен трюфел и иланг-иланг, смесени със свеж бергамот. Сърцевината крие измислената "черна орхидея" на Том Форд, завършвайки с тъмен шоколад, пачули и тамян.', 160],
                    ['ysl', 'YSL Libre', 'ysl.jpg', 'Елегантен женски аромат с френска лавандула и портокалов цвят', 'Libre означава "свободен". Ароматът играе с напрежението между мъжествената структура на класическия фужер и женствеността. Комбинира лавандулова есенция от Франция с чувствеността на марокански портокалов цвят.', 95],
                    ['versace', 'Versace Eros', 'versace.jpg', 'Интензивен и свеж с мента, зелена ябълка и ванилия', 'Вдъхновен от гръцката митология. Ароматът интерпретира мъжествеността чрез свежа аура от листа на мента, италиански лимон и зелена ябълка. Базата осигурява страст с ванилия от Мадагаскар, ветивер и дъбов мъх.', 85]
                ];

                const insertStmt = db.prepare("INSERT INTO Products (slug, title, image, short_desc, long_desc, price) VALUES (?, ?, ?, ?, ?, ?)");
                
                initialProducts.forEach(product => {
                    insertStmt.run(product);
                });
                
                insertStmt.finalize();
            }
        });
    });


    // основният път - какво да се случи, когато някой отвори началната страница
    app.get('/', function (req, res) { 

        db.all("SELECT * FROM Products", [], function(err, productsFromDB) {
            if (err) {
                console.error("Грешка при зареждане на каталога", err.message);
                return res.status(500).send("Грешка при зареждане на магазина.");
            }
            
            // изпращаме данните към index.ejs
            res.render('index', { products: productsFromDB });
        });
    });

    app.get('/admin', function (req, res) {
        
        db.all("SELECT * FROM Orders ORDER BY id DESC", [], function(err, orders) {
            if (err) return res.status(500).send("Грешка при зареждане на поръчките.");

            // взимаме продуктите и броя на продажбите за всеки от тях
            const productsQuery = `
                SELECT Products.*, 
                (SELECT COUNT(*) FROM Orders WHERE Orders.product_slug = Products.slug) as sales_count 
                FROM Products
            `;

            db.all(productsQuery, [], function(err, products) {
                if (err) return res.status(500).send("Грешка при зареждане на продуктите.");

                // изпращаме и двата масива с данни към admin.ejs
                res.render('admin', { orders: orders, products: products });
            });
        });
    });


    app.get('/admin/add-product', function(req, res) {
        res.render('admin-add');
    });

    // добавяне на нов парфюм от админ панела
    app.post('/admin/add-product', function(req, res) {
        // взимаме всички попълнени данни от полетата
        const title = req.body.title;
        const slug = req.body.slug;
        const price = req.body.price;
        const short_desc = req.body.short_desc;
        const long_desc = req.body.long_desc;
        const image = req.body.image;

        // подготвяме заявката
        const insertQuery = "INSERT INTO Products (title, slug, price, short_desc, long_desc, image) VALUES (?, ?, ?, ?, ?, ?)";

        db.run(insertQuery, [title, slug, price, short_desc, long_desc, image], function(err) {

            if (err) {
                console.error("Грешка при запис на продукт.", err.message);
                return res.status(500).send("Възникна грешка при запазване в базата данни.");
            }

            // ако всичко е успешно, връщаме собственика обратно в главния админ панел
            res.redirect('/admin');
        });
    });


    // изтриване на продукт от админ панела
    app.post('/admin/delete-product/:slug', function(req, res) {
        // взимаме slug-а на парфюма директно от линка
        const productSlug = req.params.slug;

        // подготвяме заявката за триене
        const deleteQuery = "DELETE FROM Products WHERE slug = ?";

        // изпълняваме заявката в базата данни
        db.run(deleteQuery, [productSlug], function(err) {
            if (err) {
                console.error("Грешка при триене на продукт.", err.message);
                return res.status(500).send("Възникна грешка при изтриването на продукта.");
            }

            // презареждаме админ панела
            res.redirect('/admin');
        });
    });

    // отваряне на формата за редакция от админ панела
    app.get('/admin/edit-product/:slug', function(req, res) {
        const productSlug = req.params.slug;

        // търсим конкретния парфюм в базата
        db.get("SELECT * FROM Products WHERE slug = ?", [productSlug], function(err, product) {
            if (err || !product) {
                console.error("Грешка при намиране на продукта за редакция.");
                return res.status(404).send("Парфюмът не е намерен.");
            }

            // ако го намерим, отваряме admin-edit и му подаваме данните
            res.render('admin-edit', { product: product });
        });
    });

    // запазване на промените след редакция от админ панела
    app.post('/admin/edit-product/:slug', function(req, res) {
        // взимаме оригиналния slug от адреса, за да кажем на базата кой продукт редактираме
        const oldSlug = req.params.slug; 

        // взимаме новите стойности, които потребителят е попълнил
        const title = req.body.title;
        const newSlug = req.body.slug;
        const price = req.body.price;
        const short_desc = req.body.short_desc;
        const long_desc = req.body.long_desc;
        const image = req.body.image;

        // подготвяме заявката за обновяване
        const updateQuery = `
            UPDATE Products 
            SET title = ?, slug = ?, price = ?, short_desc = ?, long_desc = ?, image = ? 
            WHERE slug = ?
        `;

        db.run(updateQuery, [title, newSlug, price, short_desc, long_desc, image, oldSlug], function(err) {
            if (err) {
                console.error("Техническа грешка при редакция.", err.message);
                return res.status(500).send("Възникна грешка при обновяване на продукта в базата данни.");
            }

            // пренасочваме собственика обратно към админ панела
            res.redirect('/admin');
        });
    });



    // показване на страница за всеки парфюм
    app.get('/product/:perfumeName', function (req, res) {
    
        const requestedPerfume = req.params.perfumeName;

        db.get("SELECT * FROM Products WHERE slug = ?", [requestedPerfume], function (err, productRow) {
            
            if (err) {
                console.error("Грешка при заявката.", err.message);
                return res.status(500).send("Възникна грешка на сървъра.");
            }
            // ако парфюмът съществува
            if (productRow) {
                
                // търсим всички ревюта за този парфюм
                db.all("SELECT * FROM Reviews WHERE product_slug = ?", [requestedPerfume], function (err, reviewRows) {
                    if (err) return res.status(500).send("Грешка при зареждане на ревютата.");

                    // изпращаме на product и парфюма, и масива с ревютата
                    res.render('product', { product: productRow, reviews: reviewRows  });
                });

            } else {
                res.status(404).send('<h1>Тази страница не съществува!</h1>');
            }
        });
    });

    // обработка на поръчки от формата в product.ejs
    app.post('/buy', function (req, res) {
        
        const productSlug = req.body.productSlug;
        const customerName = req.body.customerName;
        const customerAddress = req.body.customerAddress;
        const customerEmail = req.body.customerEmail;
        
        const orderQuery = "INSERT INTO Orders (product_slug, customer_name, customer_address, customer_email) VALUES (?, ?, ?, ?)";

        db.run(orderQuery, [productSlug, customerName, customerAddress, customerEmail], function (err) {
                if (err) {
                    console.error("Грешка при запис на поръчка.", err.message);
                    return res.status(500).send("Възникна грешка при обработка на поръчката.");
                }
                // показваме страницата thanks с името на клиента
                res.render('thanks', { customerName: customerName });
            }
        );
    });

    // добавяне на ревю от формата в product.ejs
    app.post('/add-review', function (req, res) {

        const productSlug = req.body.productSlug;
        const customerEmail = req.body.customerEmail;
        const reviewRating = req.body.reviewRating;
        const reviewText = req.body.reviewText;


        // питаме има ли ревю за този парфюм от този имейл
        db.get("SELECT * FROM Reviews WHERE product_slug = ? AND customer_email = ?", [productSlug, customerEmail], function(err, existingReview) {
            
            if (err) {
                console.error(err.message);
                return res.status(500).send("Грешка при проверка на ревютата.");
            }

            if (existingReview) {
                // показваме error.ejs, като му подаваме slug-а на продукта, за да може да сложи линк към него
                return res.render('error', { productSlug: productSlug });
            }
            
            // когато няма оставено ревю от този имейл за този парфюм
            const reviewQuery = "INSERT INTO Reviews (product_slug, customer_email, rating, review_text) VALUES (?, ?, ?, ?)";

            db.run(reviewQuery, [productSlug, customerEmail, reviewRating, reviewText], function (err) {
                    if (err) {
                        console.error("Грешка при запис на ревю:", err.message);
                        return res.status(500).send("Възникна грешка при запис на отзива.");
                    }

                    res.redirect('/product/' + productSlug);
                }
            );
        });
    });

    // стартираме сървъра да слуша на порт 3000
    app.listen(PORT, function () {
        console.log(`Сървърът работи на порт ${PORT} (http://localhost:3000)`);
    });
