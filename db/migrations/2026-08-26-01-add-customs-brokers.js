export async function up(client) {
  // 1. Create customs_brokers table
  await client.query(`
    CREATE TABLE IF NOT EXISTS customs_brokers (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) UNIQUE NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );
  `);

  // 2. Create customs_broker_emails table
  await client.query(`
    CREATE TABLE IF NOT EXISTS customs_broker_emails (
      id SERIAL PRIMARY KEY,
      broker_id INT REFERENCES customs_brokers(id) ON DELETE CASCADE,
      type VARCHAR(10) NOT NULL CHECK (type IN ('PARS', 'PAPS')),
      email VARCHAR(255) NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      CONSTRAINT unique_broker_type_email UNIQUE (broker_id, type, email)
    );
  `);

  // 3. Seed data
  const brokersSeed = [
    {
      name: "Cole International",
      emails: [
        { type: "PARS", email: "forteriecustoms@coleintl.com" },
        { type: "PARS", email: "windsorcustoms@coleintl.com" },
        { type: "PARS", email: "ems.release@coleintl.com" },
        { type: "PAPS", email: "forteriecustoms@coleintl.com" },
        { type: "PAPS", email: "buffalorelease@coleintl.com" }
      ]
    },
    {
      name: "Farrow",
      emails: [
        { type: "PARS", email: "PARS@farrow.com" },
        { type: "PAPS", email: "uscustomsdocs@farrow.com" }
      ]
    },
    {
      name: "DSV",
      emails: [
        { type: "PARS", email: "Ca.pars@ca.dsv.com" },
        { type: "PARS", email: "CA.PARS@ca.dsv.com" },
        { type: "PAPS", email: "paps@us.dsv.com" }
      ]
    },
    {
      name: "BCB International",
      emails: [
        { type: "PARS", email: "pars@bcbcanada.ca" },
        { type: "PAPS", email: "paps@bcb1.com" }
      ]
    },
    {
      name: "Willson International",
      emails: [
        { type: "PARS", email: "cdnpars@willsonintl.com" },
        { type: "PAPS", email: "paps@willsonintl.com" }
      ]
    },
    {
      name: "Livingston",
      emails: [
        { type: "PARS", email: "cdnimports@livingstonintl.com" },
        { type: "PAPS", email: "usimports@livingstonintl.com" },
        { type: "PAPS", email: "jolflores@livingstonintl.com" }
      ]
    },
    {
      name: "Buckland",
      emails: [
        { type: "PARS", email: "Opsho@buckland.com" },
        { type: "PAPS", email: "Bucklandph@buckland.com" }
      ]
    },
    {
      name: "DHL / Danzas",
      emails: [
        { type: "PARS", email: "sarnia.pars@dhl.com" },
        { type: "PAPS", email: "ICS.PHN@DHL.COM" },
        { type: "PAPS", email: "ics.buf_lew@dhl.com" }
      ]
    },
    {
      name: "FedEx",
      emails: [
        { type: "PARS", email: "pars_central@fedex.com" },
        { type: "PAPS", email: "bpa@fedex.com" }
      ]
    },
    {
      name: "UPS",
      emails: [
        { type: "PARS", email: "upsscstruckparstoronto@ups.com" },
        { type: "PAPS", email: "Canadabrokeragecs@ups.com" },
        { type: "PAPS", email: "internationaldocs.us@ups.com" },
        { type: "PAPS", email: "Upsdetroit@ups.com" },
        { type: "PAPS", email: "Upsbuffalotd@ups.com" },
        { type: "PAPS", email: "upsblaine@ups.com" }
      ]
    },
    {
      name: "Landmark Global",
      emails: [
        { type: "PARS", email: "Itscanada@landmarkglobal.com" },
        { type: "PAPS", email: "Itsusa@landmarkglobal.com" }
      ]
    },
    {
      name: "Expeditors",
      emails: [
        { type: "PARS", email: "yqg@expeditors.com" },
        { type: "PARS", email: "Yqg-days@expeditors.com" },
        { type: "PAPS", email: "arrivalnotification@expeditors.com" }
      ]
    },
    {
      name: "Bay Brokerage",
      emails: [
        { type: "PARS", email: "release@baybrokerageinc.com" },
        { type: "PAPS", email: "Bayfax@baybrokerageus.com" }
      ]
    },
    {
      name: "Priority Worldwide",
      emails: [
        { type: "PAPS", email: "imports@priorityworldwide.com" }
      ]
    },
    {
      name: "Trans American",
      emails: [
        { type: "PARS", email: "tacanada@tacustoms.com" },
        { type: "PAPS", email: "release@tacustoms.com" }
      ]
    },
    {
      name: "BGL Brokerage",
      emails: [
        { type: "PARS", email: "pars@bglbrokerage.com" }
      ]
    },
    {
      name: "Bridgeview Brokers",
      emails: [
        { type: "PARS", email: "mail@bridgeviewbrokers.com" }
      ]
    },
    {
      name: "GHY",
      emails: [
        { type: "PARS", email: "release@ghy.com" },
        { type: "PARS", email: "release-staff@ghy.com" },
        { type: "PAPS", email: "pembina@ghy.com" }
      ]
    },
    {
      name: "DB Schenker",
      emails: [
        { type: "PARS", email: "pars@dbschenker.com" }
      ]
    },
    {
      name: "Deringer",
      emails: [
        { type: "PAPS", email: "buffalo-paps@anderinger.com" },
        { type: "PAPS", email: "detroitmanaged-paps@anderinger.com" },
        { type: "PAPS", email: "Detroit-paps@anderinger.com" },
        { type: "PAPS", email: "AlexBay-PAPS@anderinger.com" },
        { type: "PAPS", email: "Champlain-PAPS@anderinger.com" },
        { type: "PAPS", email: "DerbyLine-PAPS@anderinger.com" },
        { type: "PAPS", email: "PortHuron-PAPS@anderinger.com" },
        { type: "PAPS", email: "Sweetgrass-PAPS@anderinger.com" }
      ]
    },
    {
      name: "Near North",
      emails: [
        { type: "PARS", email: "importingteam@nearnorthcustoms.com" },
        { type: "PAPS", email: "entry@nearnorthus.com" }
      ]
    },
    {
      name: "Border Brokers",
      emails: [
        { type: "PARS", email: "release@borderbrokers.com" },
        { type: "PAPS", email: "usrelease@borderbrokers.com" }
      ]
    },
    {
      name: "International Trade Solutions",
      emails: [
        { type: "PAPS", email: "support@itscustoms.com" }
      ]
    },
    {
      name: "Fairmont Logistics",
      emails: [
        { type: "PARS", email: "Ervin@fairmontlogistics.com" },
        { type: "PARS", email: "Jorge@fairmontlogistics.com" }
      ]
    },
    {
      name: "C.H. Robinson",
      emails: [
        { type: "PARS", email: "dl-mil-pars@chrobinson.com" },
        { type: "PARS", email: "Mil-teamdocsmtl@chrobinson.com" },
        { type: "PAPS", email: "PAPS@CHROBINSON.COM" },
        { type: "PAPS", email: "henry-paps@chrobinson.com" }
      ]
    },
    {
      name: "Delmar",
      emails: [
        { type: "PARS", email: "Pars@delmar.ca" },
        { type: "PAPS", email: "Paps@delmarusa.com" }
      ]
    },
    {
      name: "Carson",
      emails: [
        { type: "PARS", email: "clearance@carson.ca" }
      ]
    },
    {
      name: "Bollore",
      emails: [
        { type: "PAPS", email: "crossborder.usa@bollore.com" }
      ]
    },
    {
      name: "Thompson Ahern",
      emails: [
        { type: "PARS", email: "pars@taco.ca" }
      ]
    },
    {
      name: "HOC",
      emails: [
        { type: "PARS", email: "hocwindsor@hocltd.com" },
        { type: "PAPS", email: "paps@hocusa.us" }
      ]
    },
    {
      name: "Total Customs",
      emails: [
        { type: "PARS", email: "operations@totalcustoms.ca" }
      ]
    },
    {
      name: "Link Corp",
      emails: [
        { type: "PARS", email: "imports@linkcorp.ca" },
        { type: "PAPS", email: "export@linkcorp.ca" }
      ]
    },
    {
      name: "LEI",
      emails: [
        { type: "PARS", email: "customsdocs@lei.ca" }
      ]
    },
    {
      name: "W.G. McKay",
      emails: [
        { type: "PARS", email: "ports@wgmckay.com" }
      ]
    },
    {
      name: "Northern Customs Broker",
      emails: [
        { type: "PARS", email: "release@northerncustoms.com" },
        { type: "PAPS", email: "release@northerncustoms.com" }
      ]
    },
    {
      name: "JAS",
      emails: [
        { type: "PAPS", email: "us-dtw-chb@jas.com" }
      ]
    },
    {
      name: "Cross Border",
      emails: [
        { type: "PAPS", email: "exports@crossborder.net" }
      ]
    },
    {
      name: "Axxess",
      emails: [
        { type: "PARS", email: "Pars@axxessintl.com" },
        { type: "PAPS", email: "Paps@axxessintl.com" }
      ]
    },
    {
      name: "PCB (Pacific Custom Broker)",
      emails: [
        { type: "PARS", email: "pars@pcbfreight.com" },
        { type: "PAPS", email: "Operations@pcbusa.com" }
      ]
    },
    {
      name: "BDP",
      emails: [
        { type: "PARS", email: "customs.canada@bdpint.com" },
        { type: "PAPS", email: "DuPontTruck@bdpint.com" }
      ]
    },
    {
      name: "Counselor",
      emails: [
        { type: "PARS", email: "pars@counselorcustoms.ca" }
      ]
    },
    {
      name: "Hosford International",
      emails: [
        { type: "PAPS", email: "import@hosfordinternational.com" }
      ]
    },
    {
      name: "J&B Customs",
      emails: [
        { type: "PARS", email: "Documents@jandbcustoms.com" }
      ]
    },
    {
      name: "CEVA",
      emails: [
        { type: "PAPS", email: "Sh-am-us-gmtruck@cevalogistics.com" },
        { type: "PAPS", email: "SH-AM-US-CEVANBORDER@CevaLogistics.com" },
        { type: "PAPS", email: "dan.mitchell@cevalogistics.com" },
        { type: "PAPS", email: "SH-AM-US-LOREAL@Cevalogistics.com" }
      ]
    },
    {
      name: "Sterling Customs Brokers",
      emails: [
        { type: "PARS", email: "info@sterlingcustomsbrokers.com" }
      ]
    },
    {
      name: "EDI / J.D. Irving",
      emails: [
        { type: "PARS", email: "REPS@edicb.com" }
      ]
    },
    {
      name: "Universal Logistics",
      emails: [
        { type: "PARS", email: "pars@universallogistics.ca" },
        { type: "PARS", email: "lgray@universallogistics.ca" },
        { type: "PAPS", email: "paps@universallogisticsusa.com" }
      ]
    },
    {
      name: "Triumph",
      emails: [
        { type: "PARS", email: "customs@triumph.ca" }
      ]
    },
    {
      name: "Kuehne + Nagel",
      emails: [
        { type: "PARS", email: "pars@kuehne-nagel.com" },
        { type: "PAPS", email: "can_central_usabrokerage@kuehne-nagel.com" },
        { type: "PAPS", email: "northern.border@kuehne-nagel.com" }
      ]
    },
    {
      name: "Welke",
      emails: [
        { type: "PARS", email: "csr@welke.com" },
        { type: "PARS", email: "comnicholas@welke.com" },
        { type: "PARS", email: "sachin@welke.com" },
        { type: "PARS", email: "harish@welke.com" },
        { type: "PARS", email: "dawn@welke.comm" },
        { type: "PAPS", email: "usaentry@welkeusa.com" },
        { type: "PAPS", email: "usaentry@welke.com" }
      ]
    },
    {
      name: "J.W. Smith",
      emails: [
        { type: "PARS", email: "imports@jwsmith.com" }
      ]
    },
    {
      name: "Jori Intl",
      emails: [
        { type: "PARS", email: "Katherine@jorilogistics.com" },
        { type: "PARS", email: "Harprit@jori.ca" },
        { type: "PARS", email: "manifests@jori.ca" }
      ]
    },
    {
      name: "Skyway",
      emails: [
        { type: "PARS", email: "importdouane@skywayintl.com" }
      ]
    },
    {
      name: "Noatum",
      emails: [
        { type: "PARS", email: "Cuspars@noatumlogistics.com" }
      ]
    },
    {
      name: "W2C",
      emails: [
        { type: "PARS", email: "pars@w2c.ca" }
      ]
    },
    {
      name: "SureWerx",
      emails: [
        { type: "PARS", email: "supplychain@surewerx.com" }
      ]
    },
    {
      name: "J.B. Ellis",
      emails: [
        { type: "PARS", email: "info@jbellis.com" },
        { type: "PARS", email: "imports@jbellis.com" },
        { type: "PAPS", email: "exports@jbellis.com" }
      ]
    },
    {
      name: "CN",
      emails: [
        { type: "PARS", email: "pars@cn.ca" },
        { type: "PAPS", email: "uscustoms_brokerage@cn.ca" }
      ]
    },
    {
      name: "BOC",
      emails: [
        { type: "PAPS", email: "CHIBorder@bocintl.com" },
        { type: "PAPS", email: "CHIBorderShared@bocintl.com" }
      ]
    },
    {
      name: "Shipmolo",
      emails: [
        { type: "PAPS", email: "Compliance@Shipmolo.com" }
      ]
    },
    {
      name: "London / McCormick",
      emails: [
        { type: "PAPS", email: "kaur_hutson@mccormick.com" }
      ]
    },
    {
      name: "Sanders Brokerage",
      emails: [
        { type: "PAPS", email: "orders@sandersbrokerage.us" }
      ]
    },
    {
      name: "Klearnow",
      emails: [
        { type: "PARS", email: "weilsfood@klearnow.net" }
      ]
    },
    {
      name: "Medey",
      emails: [
        { type: "PAPS", email: "wacker@medey.com" }
      ]
    },
    {
      name: "Tahoco",
      emails: [
        { type: "PAPS", email: "paps@tahocologistics.com" }
      ]
    },
    {
      name: "Hemispheres",
      emails: [
        { type: "PARS", email: "employees@hfcan.com" }
      ]
    },
    {
      name: "Fyke Trading",
      emails: [
        { type: "PARS", email: "customs@fyketrading.com" }
      ]
    }
  ];

  for (const broker of brokersSeed) {
    const brokerRes = await client.query(
      `INSERT INTO customs_brokers (name) 
       VALUES ($1) 
       ON CONFLICT (name) DO UPDATE SET updated_at = NOW() 
       RETURNING id`,
      [broker.name]
    );
    const brokerId = brokerRes.rows[0].id;
    for (const email of broker.emails) {
      await client.query(
        `INSERT INTO customs_broker_emails (broker_id, type, email) 
         VALUES ($1, $2, $3) 
         ON CONFLICT (broker_id, type, email) DO NOTHING`,
        [brokerId, email.type, email.email]
      );
    }
  }
}
