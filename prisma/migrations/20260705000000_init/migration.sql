-- CreateTable
CREATE TABLE "cities" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "country" TEXT,
    "countryCode" TEXT,
    "admin1" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "timezone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weather_forecasts" (
    "id" SERIAL NOT NULL,
    "cityId" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "temperatureMax" DOUBLE PRECISION NOT NULL,
    "temperatureMin" DOUBLE PRECISION NOT NULL,
    "temperatureMean" DOUBLE PRECISION NOT NULL,
    "precipitationSum" DOUBLE PRECISION NOT NULL,
    "snowfallSum" DOUBLE PRECISION NOT NULL,
    "windSpeedMax" DOUBLE PRECISION NOT NULL,
    "weatherCode" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weather_forecasts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cities_normalizedName_key" ON "cities"("normalizedName");

-- CreateIndex
CREATE INDEX "weather_forecasts_cityId_idx" ON "weather_forecasts"("cityId");

-- CreateIndex
CREATE UNIQUE INDEX "weather_forecasts_cityId_date_key" ON "weather_forecasts"("cityId", "date");

-- AddForeignKey
ALTER TABLE "weather_forecasts" ADD CONSTRAINT "weather_forecasts_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

