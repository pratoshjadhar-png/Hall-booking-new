import asyncio
import os
import certifi
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

load_dotenv(".env")


async def main():
    mongo_url = os.environ["MONGO_URL"]
    use_tls = (
        mongo_url.startswith("mongodb+srv://")
        or "ssl=true" in mongo_url.lower()
        or "tls=true" in mongo_url.lower()
    )
    kwargs = {"serverSelectionTimeoutMS": 5000}
    if use_tls:
        kwargs["tlsCAFile"] = certifi.where()

    client = AsyncIOMotorClient(mongo_url, **kwargs)
    db = client[os.environ["DB_NAME"]]

    admins = await db.admins.find({}, {"_id": 0, "password": 0}).to_list(100)
    print(f"Admins found: {len(admins)}")
    for a in admins:
        print(f"  - {a}")

    client.close()


asyncio.run(main())
